package io.specbridge.domain.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "story_revisions")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StoryRevision {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id", nullable = false)
    private Long storyId;

    @Column(name = "revision_number", nullable = false)
    private int revisionNumber;

    @Column(name = "previous_description", columnDefinition = "TEXT", nullable = false)
    private String previousDescription;

    @Column(name = "new_description", columnDefinition = "TEXT", nullable = false)
    private String newDescription;

    @Column(name = "resolution_summary", nullable = false)
    private String resolutionSummary;

    @Column(name = "approved_by", nullable = false)
    private String approvedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
