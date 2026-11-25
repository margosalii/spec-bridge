package io.specbridge.service;

import com.microsoft.z3.*;
import io.specbridge.domain.entity.*;
import io.specbridge.domain.enums.BeliefStatus;
import io.specbridge.domain.enums.StoryStatus;
import io.specbridge.domain.enums.UserRole;
import io.specbridge.dto.SemanticExtractionDto;
import io.specbridge.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class Z3TomAbdCoreService {

    private final ContextBeliefRepository beliefRepository;
    private final DiscrepancyAlertRepository alertRepository;
    private final UserStoryRepository storyRepository;
    private final StoryRevisionRepository revisionRepository;
    private final AuditRecordRepository auditRepository;

    /**
     * Evaluates consistency across M_Customer and M_Developer using Microsoft Z3 SMT Solver.
     * Enables unsat-core generation (produce-unsat-cores = true) to extract Minimal Unsatisfiable Core
     * and trigger TomAbd abduction when Status == UNSATISFIABLE.
     */
    @Transactional
    public Optional<DiscrepancyAlert> verifyWithZ3AndAbduce(
            UserStory story,
            ContextBelief newBelief,
            SemanticExtractionDto extraction
    ) {
        long tStart = System.nanoTime();
        List<ContextBelief> applicable = beliefRepository.findApplicableBeliefs(story.getId()).stream()
                .filter(b -> b.getStatus() != BeliefStatus.REVISED && b.getStatus() != BeliefStatus.ABDUCED)
                .toList();

        Map<String, String> z3Cfg = Map.of("unsat_core", "true");
        try (Context ctx = new Context(z3Cfg)) {
            Solver solver = ctx.mkSolver();
            Map<String, BoolExpr> propositionalVars = new LinkedHashMap<>();
            Map<String, ContextBelief> assertionLabelToBelief = new LinkedHashMap<>();

            int idx = 1;
            for (ContextBelief b : applicable) {
                String canonicalKey = normalizeKey(b.getPredicateKey());
                BoolExpr var = propositionalVars.computeIfAbsent(canonicalKey, ctx::mkBoolConst);
                BoolExpr literal = isBeliefNegated(b) ? ctx.mkNot(var) : var;

                String label = "assert_" + idx++ + "_" + b.getContextOwner().name();
                BoolExpr tracker = ctx.mkBoolConst(label);
                solver.assertAndTrack(literal, tracker);
                assertionLabelToBelief.put(label, b);
            }

            long tZ3Start = System.nanoTime();
            Status z3Result = solver.check();
            long z3LatencyMs = Math.max(1L, (System.nanoTime() - tZ3Start) / 1_000_000L);

            if (z3Result == Status.UNSATISFIABLE) {
                Expr<?>[] unsatCoreExprs = solver.getUnsatCore();
                List<ContextBelief> conflictingBeliefs = new ArrayList<>();
                List<String> coreFormulas = new ArrayList<>();

                for (Expr<?> coreExpr : unsatCoreExprs) {
                    String label = coreExpr.toString();
                    ContextBelief cb = assertionLabelToBelief.get(label);
                    if (cb != null) {
                        cb.setStatus(BeliefStatus.CONFLICTING);
                        beliefRepository.save(cb);
                        conflictingBeliefs.add(cb);
                        coreFormulas.add(cb.getContextOwner().name() + ": " + cb.getFolExpression());
                    }
                }

                String unsatCoreText = "{ " + String.join("  ∧  ", coreFormulas) + " }  ⊢  ⊥  [Z3: UNSAT]";
                String abducedDelta = (extraction != null && extraction.getAbducedCustomerAssumption() != null
                        && !extraction.getAbducedCustomerAssumption().isBlank())
                        ? extraction.getAbducedCustomerAssumption()
                        : "Замовник неявно припускає, що обмеження '" + newBelief.getPredicateKey()
                        + "' може бути порушене без зміни архітектури сервісу.";

                ContextBelief abducedRecord = ContextBelief.builder()
                        .storyId(story.getId())
                        .contextOwner(UserRole.CUSTOMER)
                        .predicateKey("abduced_" + newBelief.getPredicateKey())
                        .folExpression("Δ_abduced: assumes(" + newBelief.getPredicateKey() + ")")
                        .sourceText(abducedDelta)
                        .status(BeliefStatus.ABDUCED)
                        .confidence(extraction != null ? extraction.getConfidence() : 0.90)
                        .globalInvariant(false)
                        .createdAt(Instant.now())
                        .build();
                beliefRepository.save(abducedRecord);

                String custExplanation = (extraction != null && extraction.getCustomerFriendlyExplanation() != null
                        && !extraction.getCustomerFriendlyExplanation().isBlank())
                        ? extraction.getCustomerFriendlyExplanation()
                        : "Ваша вимога («" + newBelief.getSourceText() + "») суперечить поточній технічній специфікації системи. Потрібно узгодити правила роботи до початку реалізації.";

                String devExplanation = (extraction != null && extraction.getDeveloperTechnicalExplanation() != null
                        && !extraction.getDeveloperTechnicalExplanation().isBlank())
                        ? extraction.getDeveloperTechnicalExplanation()
                        : "Z3 SMT-солвер зафіксував статус UNSAT. Мінімальне конфліктне ядро: " + unsatCoreText
                        + ". Абдукована гіпотеза TomAbd: " + abducedDelta;

                long totalMs = Math.max(2L, (System.nanoTime() - tStart) / 1_000_000L);
                String proofHash = sha256(unsatCoreText + "|" + abducedDelta);

                DiscrepancyAlert alert = DiscrepancyAlert.builder()
                        .storyId(story.getId())
                        .alertCode("CONF-" + (100 + alertRepository.count()))
                        .z3Status("UNSATISFIABLE")
                        .unsatCoreFormula(unsatCoreText)
                        .abducedAssumptionDelta(abducedDelta)
                        .customerExplanation(custExplanation)
                        .developerExplanation(devExplanation)
                        .resolved(false)
                        .z3LatencyMs(z3LatencyMs)
                        .totalLatencyMs(totalMs)
                        .proofHash(proofHash)
                        .detectedAt(Instant.now())
                        .build();

                DiscrepancyAlert savedAlert = alertRepository.save(alert);

                story.setStatus(StoryStatus.CONFLICT_DETECTED);
                story.setUpdatedAt(Instant.now());
                storyRepository.save(story);

                auditRepository.save(AuditRecord.builder()
                        .storyId(story.getId())
                        .pipelineStage("Z3_SMT_UNSAT_AND_TOMABD")
                        .actor("Microsoft Z3 Solver + TomAbd")
                        .inputData("Checked " + applicable.size() + " FOL assertions")
                        .outputData("UNSAT Core: " + unsatCoreText + " | Δ: " + abducedDelta)
                        .latencyMs(z3LatencyMs)
                        .sha256Hash(proofHash)
                        .createdAt(Instant.now())
                        .build());

                return Optional.of(savedAlert);
            } else {
                // SATISFIABLE: classify shared vs missing
                updateSharedAndMissing(applicable);
                auditRepository.save(AuditRecord.builder()
                        .storyId(story.getId())
                        .pipelineStage("Z3_SMT_SAT_CHECK")
                        .actor("Microsoft Z3 Solver")
                        .inputData("Checked " + applicable.size() + " FOL assertions")
                        .outputData("Status: SATISFIABLE (No logical contradiction detected)")
                        .latencyMs(z3LatencyMs)
                        .sha256Hash(sha256("SAT:" + story.getId() + ":" + applicable.size()))
                        .createdAt(Instant.now())
                        .build());
                return Optional.empty();
            }
        }
    }

    private boolean isBeliefNegated(ContextBelief belief) {
        if (belief == null) {
            return false;
        }
        // Якщо у ContextBelief з'явиться getNegated() (Boolean), розкоментуйте:
        // if (Boolean.TRUE.equals(belief.getNegated())) {
        //     return true;
        // }

        String fol = belief.getFolExpression();
        if (fol != null) {
            String trimmed = fol.trim();
            if (trimmed.startsWith("¬") || trimmed.startsWith("!")
                    || trimmed.toLowerCase(Locale.ROOT).startsWith("not ")) {
                return true;
            }
        }

        String key = belief.getPredicateKey();
        return key != null && key.toLowerCase(Locale.ROOT).startsWith("not_");
    }

    private void updateSharedAndMissing(List<ContextBelief> beliefs) {
        Set<String> custKeys = new HashSet<>();
        Set<String> devKeys = new HashSet<>();
        for (ContextBelief b : beliefs) {
            if (b.getContextOwner() == UserRole.CUSTOMER) custKeys.add(normalizeKey(b.getPredicateKey()));
            if (b.getContextOwner() == UserRole.DEVELOPER || b.getContextOwner() == UserRole.SYSTEM) {
                devKeys.add(normalizeKey(b.getPredicateKey()));
            }
        }
        for (ContextBelief b : beliefs) {
            if (b.getStatus() == BeliefStatus.CONFLICTING || b.getStatus() == BeliefStatus.REVISED) continue;
            String k = normalizeKey(b.getPredicateKey());
            if (custKeys.contains(k) && devKeys.contains(k)) {
                b.setStatus(BeliefStatus.SHARED);
            } else {
                b.setStatus(BeliefStatus.MISSING);
            }
            beliefRepository.save(b);
        }
    }

    @Transactional
    public DiscrepancyAlert resolveAlert(Long alertId, String resolutionType, String approvedBy) {
        DiscrepancyAlert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new IllegalArgumentException("Alert not found"));
        UserStory story = storyRepository.findById(alert.getStoryId())
                .orElseThrow(() -> new IllegalArgumentException("Story not found"));

        List<ContextBelief> beliefs = beliefRepository.findApplicableBeliefs(story.getId());
        for (ContextBelief b : beliefs) {
            if (!b.isGlobalInvariant() && (b.getStatus() == BeliefStatus.CONFLICTING || b.getStatus() == BeliefStatus.ABDUCED)) {
                b.setStatus(BeliefStatus.REVISED);
                beliefRepository.save(b);
            }
        }

        String prevDesc = story.getDescription();
        String newDesc;
        String newAc;
        if ("ACCEPT_TECHNICAL".equalsIgnoreCase(resolutionType)) {
            newDesc = prevDesc + " [УЗГОДЖЕНО: Реалізація виконується в межах обмежень поточної API-специфікації.]";
            newAc = story.getAcceptanceCriteria() + "\n- GIVEN діє технічне обмеження API, WHEN користувач виконує операцію поза регламентом, THEN система повертає коректне бізнес-попередження.";
        } else {
            newDesc = prevDesc + " [УЗГОДЖЕНО: Заплановано розширення API та додавання компенсуючого механізму обробки.]";
            newAc = story.getAcceptanceCriteria() + "\n- GIVEN запит потребує асинхронної або двофазної обробки, WHEN користувач ініціює дію, THEN система виконує компенсуючий сценарій.";
        }

        int nextRev = story.getRevisionNumber() + 1;
        story.setDescription(newDesc);
        story.setAcceptanceCriteria(newAc);
        story.setStatus(StoryStatus.RECONCILED);
        story.setRevisionNumber(nextRev);
        story.setUpdatedAt(Instant.now());
        storyRepository.save(story);

        revisionRepository.save(StoryRevision.builder()
                .storyId(story.getId())
                .revisionNumber(nextRev)
                .previousDescription(prevDesc)
                .newDescription(newDesc)
                .resolutionSummary("Рішення щодо конфлікту " + alert.getAlertCode() + ": " + resolutionType)
                .approvedBy(approvedBy)
                .createdAt(Instant.now())
                .build());

        alert.setResolved(true);
        alert.setChosenResolution(resolutionType);
        return alertRepository.save(alert);
    }

    public String normalizeKey(String key) {
        if (key == null) return "unknown_pred";
        return key.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]", "_");
    }

    public String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 8; i++) {
                sb.append(String.format("%02x", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(input.hashCode());
        }
    }
}
