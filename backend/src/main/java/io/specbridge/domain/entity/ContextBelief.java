package io.specbridge.domain.entity;

import io.specbridge.domain.enums.BeliefStatus;
import io.specbridge.domain.enums.UserRole;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "context_beliefs")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ContextBelief {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id")
    private Long storyId;

    @Column(name = "spec_id")
    private Long specId;

    @Enumerated(EnumType.STRING)
    @Column(name = "context_owner", nullable = false)
    private UserRole contextOwner;

    @Column(name = "predicate_key", nullable = false)
    private String predicateKey;

    @Column(name = "fol_expression", nullable = false)
    private String folExpression;

    @Column(name = "source_text", columnDefinition = "TEXT", nullable = false)
    private String sourceText;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BeliefStatus status;

    @Column(nullable = false)
    private double confidence;

    @Column(name = "global_invariant", nullable = false)
    private boolean globalInvariant;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
