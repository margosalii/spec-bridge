package io.specbridge.controller;

import io.specbridge.domain.entity.*;
import io.specbridge.domain.enums.StoryStatus;
import io.specbridge.dto.IntegrationConfigDto;
import io.specbridge.repository.*;
import io.specbridge.service.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SpecBridgeController {

    private final UserStoryRepository storyRepository;
    private final StoryRevisionRepository revisionRepository;
    private final ContextBeliefRepository beliefRepository;
    private final DiscrepancyAlertRepository alertRepository;
    private final ChatMessageRepository messageRepository;
    private final ApiSpecificationRepository specRepository;
    private final AuditRecordRepository auditRepository;
    private final AppUserRepository userRepository;

    private final OpenApiSpecificationService openApiService;
    private final InteractionOrchestratorService orchestratorService;
    private final Z3TomAbdCoreService z3CoreService;
    private final GeminiLlmShellService geminiShellService;
    private final JiraRestIntegrationService jiraService;
    private final QuantitativeExperimentService experimentService;

    @GetMapping("/stories")
    public List<UserStory> listStories() {
        return storyRepository.findAll();
    }

    @PostMapping("/stories")
    public UserStory createStory(@RequestBody UserStory story) {
        if (story.getCode() == null || story.getCode().isBlank()) {
            story.setCode("SB-" + (101 + storyRepository.count()));
        }
        story.setStatus(StoryStatus.OPEN);
        story.setRevisionNumber(1);
        story.setUpdatedAt(Instant.now());
        return storyRepository.save(story);
    }

    @GetMapping("/stories/{id}/revisions")
    public List<StoryRevision> getRevisions(@PathVariable Long id) {
        return revisionRepository.findByStoryIdOrderByRevisionNumberDesc(id);
    }

    @GetMapping("/specs")
    public List<ApiSpecification> listSpecs() {
        return specRepository.findAllByOrderByUploadedAtDesc();
    }

    @PostMapping("/specs/upload")
    public ResponseEntity<?> uploadOpenApiSpec(@RequestParam("file") MultipartFile file, Authentication auth) {
        try {
            String yamlContent = new String(file.getBytes(), StandardCharsets.UTF_8);
            String uploader = auth != null ? auth.getName() : "developer";
            return ResponseEntity.ok(openApiService.importOpenApiYaml(yamlContent, uploader));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/specs/raw")
    public ResponseEntity<?> uploadRawYaml(@RequestBody Map<String, String> payload, Authentication auth) {
        try {
            String yamlContent = payload.getOrDefault("yaml", "");
            String uploader = auth != null ? auth.getName() : "developer";
            return ResponseEntity.ok(openApiService.importOpenApiYaml(yamlContent, uploader));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/stories/{id}/messages")
    public List<ChatMessage> getMessages(@PathVariable Long id) {
        return messageRepository.findByStoryIdOrderByCreatedAtAsc(id);
    }

    @PostMapping("/stories/{id}/messages")
    public ResponseEntity<?> postMessage(@PathVariable Long id, @RequestBody Map<String, String> payload, Authentication auth) {
        try {
            AppUser currentUser = userRepository.findByEmail(auth.getName()).orElseThrow();
            String content = payload.getOrDefault("content", "");
            return ResponseEntity.ok(orchestratorService.processMessage(
                    id,
                    currentUser.getFullName(),
                    currentUser.getRole(),
                    content,
                    "WEB"
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/stories/{id}/beliefs")
    public List<ContextBelief> getApplicableBeliefs(@PathVariable Long id) {
        return beliefRepository.findApplicableBeliefs(id);
    }

    @GetMapping("/stories/{id}/alerts")
    public List<DiscrepancyAlert> getAlerts(@PathVariable Long id) {
        return alertRepository.findByStoryIdOrderByDetectedAtDesc(id);
    }

    @PostMapping("/alerts/{alertId}/resolve")
    public DiscrepancyAlert resolveAlert(@PathVariable Long alertId, @RequestBody Map<String, String> payload, Authentication auth) {
        AppUser user = userRepository.findByEmail(auth.getName()).orElse(null);
        String approver = user != null ? user.getFullName() + " (" + user.getRole() + ")" : auth.getName();
        return z3CoreService.resolveAlert(alertId, payload.get("resolutionType"), approver);
    }

    @PostMapping("/alerts/{alertId}/rate")
    public DiscrepancyAlert rateAlert(@PathVariable Long alertId, @RequestBody Map<String, Integer> payload) {
        DiscrepancyAlert alert = alertRepository.findById(alertId).orElseThrow();
        alert.setExplanationRating(payload.getOrDefault("rating", 5));
        return alertRepository.save(alert);
    }

    @PostMapping("/alerts/{alertId}/push-jira")
    public ResponseEntity<?> pushAlertToJira(@PathVariable Long alertId) {
        try {
            DiscrepancyAlert alert = alertRepository.findById(alertId).orElseThrow();
            UserStory story = storyRepository.findById(alert.getStoryId()).orElseThrow();
            jiraService.postAlertCommentToJira(story, alert);
            return ResponseEntity.ok(Map.of("status", "Коментар опубліковано в Jira (" + story.getJiraIssueKey() + ")"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/integrations/gemini")
    public IntegrationConfigDto.GeminiConfig getGeminiConfig() {
        return geminiShellService.getConfig();
    }

    @PostMapping("/integrations/gemini")
    public IntegrationConfigDto.GeminiConfig saveGeminiConfig(@RequestBody IntegrationConfigDto.GeminiConfig cfg) {
        return geminiShellService.updateConfig(cfg);
    }

    @GetMapping("/integrations/jira")
    public IntegrationConfigDto.JiraConfig getJiraConfig() {
        return jiraService.getConfig();
    }

    @PostMapping("/integrations/jira")
    public IntegrationConfigDto.JiraConfig saveJiraConfig(@RequestBody IntegrationConfigDto.JiraConfig cfg) {
        return jiraService.updateConfig(cfg);
    }

    @PostMapping("/integrations/jira/sync")
    public ResponseEntity<?> syncFromJira() {
        try {
            return ResponseEntity.ok(jiraService.syncIssuesFromJira());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/experiments/batch")
    public ResponseEntity<?> runBatchExperiment(@RequestBody Map<String, Object> payload) {
        try {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> dataset = (List<Map<String, Object>>) payload.get("dataset");
            int runs = Integer.parseInt(String.valueOf(payload.getOrDefault("runs", 3)));
            return ResponseEntity.ok(experimentService.executeBatchDatasetExperiment(dataset, runs));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/audit")
    public List<AuditRecord> getAuditRecords() {
        return auditRepository.findAllByOrderByCreatedAtDesc();
    }
}
