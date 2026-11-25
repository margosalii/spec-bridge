package io.specbridge.service;

import io.specbridge.domain.entity.*;
import io.specbridge.domain.enums.BeliefStatus;
import io.specbridge.domain.enums.UserRole;
import io.specbridge.dto.SemanticExtractionDto;
import io.specbridge.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class InteractionOrchestratorService {

    private final UserStoryRepository storyRepository;
    private final ChatMessageRepository messageRepository;
    private final ContextBeliefRepository beliefRepository;
    private final AuditRecordRepository auditRepository;
    private final GeminiLlmShellService geminiShellService;
    private final Z3TomAbdCoreService z3CoreService;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional
    public Map<String, Object> processMessage(
            Long storyId,
            String senderName,
            UserRole senderRole,
            String rawText,
            String channel
    ) {
        long t0 = System.nanoTime();
        UserStory story = storyRepository.findById(storyId)
                .orElseThrow(() -> new IllegalArgumentException("User Story not found: " + storyId));

        String maskedText = geminiShellService.maskSensitive(rawText);

        List<ContextBelief> technicalContext = beliefRepository.findApplicableBeliefs(storyId).stream()
                .filter(b -> (b.getContextOwner() == UserRole.DEVELOPER || b.getContextOwner() == UserRole.SYSTEM)
                        && b.getStatus() != BeliefStatus.REVISED)
                .toList();

        long tLlmStart = System.nanoTime();
        SemanticExtractionDto extraction = geminiShellService.extractSemanticsWithGemini(maskedText, technicalContext);
        long llmMs = Math.max(5L, (System.nanoTime() - tLlmStart) / 1_000_000L);

        auditRepository.save(AuditRecord.builder()
                .storyId(storyId)
                .pipelineStage("GEMINI_SEMANTIC_PARSE")
                .actor("GeminiShell (" + geminiShellService.getConfig().getModel() + ")")
                .inputData(maskedText)
                .outputData(extraction.getFolExpression() + " [key=" + extraction.getPredicateKey() + "]")
                .latencyMs(llmMs)
                .sha256Hash(z3CoreService.sha256(extraction.getFolExpression()))
                .createdAt(Instant.now())
                .build());

        ChatMessage userMsg = messageRepository.save(ChatMessage.builder()
                .storyId(storyId)
                .senderName(senderName)
                .senderRole(senderRole)
                .content(rawText)
                .maskedContent(maskedText)
                .extractedFol(extraction.getFolExpression())
                .channel(channel != null ? channel : "WEB")
                .createdAt(Instant.now())
                .build());

        messagingTemplate.convertAndSend("/topic/stories/" + storyId + "/messages", userMsg);

        ContextBelief belief = beliefRepository.save(ContextBelief.builder()
                .storyId(storyId)
                .contextOwner(senderRole)
                .predicateKey(extraction.getPredicateKey())
                .folExpression(extraction.getFolExpression())
                .sourceText(rawText)
                .status(BeliefStatus.ACTIVE)
                .confidence(extraction.getConfidence())
                .globalInvariant(senderRole == UserRole.DEVELOPER)
                .createdAt(Instant.now())
                .build());

        Optional<DiscrepancyAlert> alertOpt = z3CoreService.verifyWithZ3AndAbduce(story, belief, extraction);

        ChatMessage assistantMsg = null;
        if (alertOpt.isPresent()) {
            DiscrepancyAlert alert = alertOpt.get();
            long totalMs = Math.max(10L, (System.nanoTime() - t0) / 1_000_000L);
            alert.setTotalLatencyMs(totalMs);

            String summary = "Виявлено розбіжність вимог (" + alert.getAlertCode() + ") за " + totalMs + " мс.\n"
                    + "Приховане припущення: " + alert.getAbducedAssumptionDelta();

            assistantMsg = messageRepository.save(ChatMessage.builder()
                    .storyId(storyId)
                    .senderName("SpecBridge Асистент")
                    .senderRole(UserRole.LLM_ASSISTANT)
                    .content(summary)
                    .maskedContent(alert.getUnsatCoreFormula())
                    .extractedFol(alert.getUnsatCoreFormula())
                    .linkedAlertId(alert.getId())
                    .channel("Z3_CORE")
                    .createdAt(Instant.now())
                    .build());

            messagingTemplate.convertAndSend("/topic/stories/" + storyId + "/messages", assistantMsg);
            messagingTemplate.convertAndSend("/topic/stories/" + storyId + "/alerts", alert);
        }

        return Map.of(
                "userMessage", userMsg,
                "assistantMessage", assistantMsg != null ? assistantMsg : Map.of(),
                "alert", alertOpt.orElse(null)
        );
    }
}
