package io.specbridge.domain.entity;

import io.specbridge.domain.enums.StoryStatus;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "user_stories")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class UserStory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(name = "jira_issue_key")
    private String jiraIssueKey;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String description;

    @Column(name = "acceptance_criteria", columnDefinition = "TEXT", nullable = false)
    private String acceptanceCriteria;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StoryStatus status;

    @Column(name = "revision_number", nullable = false)
    private int revisionNumber;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
