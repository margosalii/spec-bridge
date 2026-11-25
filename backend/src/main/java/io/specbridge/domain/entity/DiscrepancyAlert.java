package io.specbridge.domain.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "discrepancy_alerts")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DiscrepancyAlert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id", nullable = false)
    private Long storyId;

    @Column(name = "alert_code", nullable = false)
    private String alertCode;

    @Column(name = "z3_status", nullable = false)
    private String z3Status;

    @Column(name = "unsat_core_formula", columnDefinition = "TEXT", nullable = false)
    private String unsatCoreFormula;

    @Column(name = "abduced_assumption_delta", columnDefinition = "TEXT", nullable = false)
    private String abducedAssumptionDelta;

    @Column(name = "customer_explanation", columnDefinition = "TEXT", nullable = false)
    private String customerExplanation;

    @Column(name = "developer_explanation", columnDefinition = "TEXT", nullable = false)
    private String developerExplanation;

    @Column(nullable = false)
    private boolean resolved;

    @Column(name = "chosen_resolution")
    private String chosenResolution;

    @Column(name = "explanation_rating")
    private Integer explanationRating;

    @Column(name = "z3_latency_ms", nullable = false)
    private long z3LatencyMs;

    @Column(name = "total_latency_ms", nullable = false)
    private long totalLatencyMs;

    @Column(name = "proof_hash", nullable = false)
    private String proofHash;

    @Column(name = "detected_at", nullable = false)
    private Instant detectedAt;
}
