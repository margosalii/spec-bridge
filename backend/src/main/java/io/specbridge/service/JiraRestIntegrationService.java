package io.specbridge.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.specbridge.domain.entity.AuditRecord;
import io.specbridge.domain.entity.DiscrepancyAlert;
import io.specbridge.domain.entity.UserStory;
import io.specbridge.domain.enums.StoryStatus;
import io.specbridge.dto.IntegrationConfigDto;
import io.specbridge.repository.AuditRecordRepository;
import io.specbridge.repository.UserStoryRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class JiraRestIntegrationService {

    @Value("${integration.jira.base-url:}")
    private String initialBaseUrl;

    @Value("${integration.jira.email:}")
    private String initialEmail;

    @Value("${integration.jira.api-token:}")
    private String initialApiToken;

    @Value("${integration.jira.project-key:}")
    private String initialProjectKey;

    private IntegrationConfigDto.JiraConfig config;
    private final UserStoryRepository storyRepository;
    private final AuditRecordRepository auditRepository;
    private final Z3TomAbdCoreService z3CoreService;
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @PostConstruct
    public void init() {
        this.config = new IntegrationConfigDto.JiraConfig(initialBaseUrl, initialEmail, initialApiToken, initialProjectKey);
    }

    public IntegrationConfigDto.JiraConfig getConfig() {
        return config;
    }

    public IntegrationConfigDto.JiraConfig updateConfig(IntegrationConfigDto.JiraConfig updated) {
        if (updated.getBaseUrl() != null) config.setBaseUrl(updated.getBaseUrl().trim().replaceAll("/+$", ""));
        if (updated.getEmail() != null) config.setEmail(updated.getEmail().trim());
        if (updated.getApiToken() != null) config.setApiToken(updated.getApiToken().trim());
        if (updated.getProjectKey() != null) config.setProjectKey(updated.getProjectKey().trim());
        return config;
    }

    public List<UserStory> syncIssuesFromJira() {
        validateJiraConfig();
        long t0 = System.nanoTime();
        String jql = "project = " + config.getProjectKey() + " ORDER BY created DESC";
        String url = config.getBaseUrl() + "/rest/api/3/search/jql?jql=" + jql + "&fields=summary,description,status";

        HttpHeaders headers = buildAuthHeaders();
        ResponseEntity<String> response = restTemplate.exchange(url, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        List<UserStory> imported = new ArrayList<>();
        try {
            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode issues = root.path("issues");
            for (JsonNode issue : issues) {
                String key = issue.path("key").asText();
                String summary = issue.path("fields").path("summary").asText();
                String descText = extractAdfPlainText(issue.path("fields").path("description"));
                if (descText.isBlank()) descText = summary;

                UserStory story = storyRepository.findByJiraIssueKey(key)
                        .orElse(UserStory.builder()
                                .code(key)
                                .jiraIssueKey(key)
                                .status(StoryStatus.OPEN)
                                .revisionNumber(1)
                                .build());

                story.setTitle(summary);
                story.setDescription(descText);
                story.setAcceptanceCriteria("- Імпортовано з Jira (" + key + ")");
                story.setUpdatedAt(Instant.now());
                imported.add(storyRepository.save(story));
            }
        } catch (Exception e) {
            throw new RuntimeException("Помилка розбору відповіді Jira API: " + e.getMessage(), e);
        }

        long elapsedMs = Math.max(5L, (System.nanoTime() - t0) / 1_000_000L);
        auditRepository.save(AuditRecord.builder()
                .pipelineStage("JIRA_IMPORT")
                .actor("JiraRestClient")
                .inputData("Project: " + config.getProjectKey())
                .outputData("Синхронізовано " + imported.size() + " задач із Jira")
                .latencyMs(elapsedMs)
                .sha256Hash(z3CoreService.sha256("JIRA:" + imported.size()))
                .createdAt(Instant.now())
                .build());

        return imported;
    }

    public void postAlertCommentToJira(UserStory story, DiscrepancyAlert alert) {
        if (story.getJiraIssueKey() == null || story.getJiraIssueKey().isBlank()) {
            throw new IllegalStateException("Ця задача не прив'язана до ключа Jira.");
        }
        validateJiraConfig();

        String url = config.getBaseUrl() + "/rest/api/3/issue/" + story.getJiraIssueKey() + "/comment";
        String commentText = "[SpecBridge - " + alert.getAlertCode() + "] "
                + "Виявлено розбіжність вимог (" + alert.getZ3Status() + "). "
                + "Приховане припущення: " + alert.getAbducedAssumptionDelta() + " | "
                + "Пояснення: " + alert.getCustomerExplanation();

        Map<String, Object> adfBody = Map.of(
                "body", Map.of(
                        "type", "doc",
                        "version", 1,
                        "content", List.of(
                                Map.of(
                                        "type", "paragraph",
                                        "content", List.of(Map.of("type", "text", "text", commentText))
                                )
                        )
                )
        );

        restTemplate.postForEntity(url, new HttpEntity<>(adfBody, buildAuthHeaders()), String.class);
    }

    private void validateJiraConfig() {
        if (config.getBaseUrl() == null || config.getBaseUrl().isBlank()
                || config.getEmail() == null || config.getEmail().isBlank()
                || config.getApiToken() == null || config.getApiToken().isBlank()) {
            throw new IllegalStateException("Jira REST API не налаштовано. Вкажіть Base URL, Email та API Token.");
        }
    }

    private HttpHeaders buildAuthHeaders() {
        String rawAuth = config.getEmail() + ":" + config.getApiToken();
        String encoded = Base64.getEncoder().encodeToString(rawAuth.getBytes(StandardCharsets.UTF_8));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Authorization", "Basic " + encoded);
        return headers;
    }

    private String extractAdfPlainText(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return "";
        if (node.isTextual()) return node.asText();
        StringBuilder sb = new StringBuilder();
        if (node.has("text")) {
            sb.append(node.get("text").asText()).append(" ");
        }
        if (node.has("content") && node.get("content").isArray()) {
            for (JsonNode child : node.get("content")) {
                sb.append(extractAdfPlainText(child));
            }
        }
        return sb.toString().trim();
    }
}
