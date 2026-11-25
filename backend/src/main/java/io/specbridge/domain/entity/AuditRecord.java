package io.specbridge.domain.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "audit_records")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class AuditRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id")
    private Long storyId;

    @Column(name = "pipeline_stage", nullable = false)
    private String pipelineStage;

    @Column(nullable = false)
    private String actor;

    @Column(name = "input_data", columnDefinition = "TEXT", nullable = false)
    private String inputData;

    @Column(name = "output_data", columnDefinition = "TEXT", nullable = false)
    private String outputData;

    @Column(name = "latency_ms", nullable = false)
    private long latencyMs;

    @Column(name = "sha256_hash", nullable = false)
    private String sha256Hash;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
