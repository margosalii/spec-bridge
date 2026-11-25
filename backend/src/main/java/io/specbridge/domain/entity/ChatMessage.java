package io.specbridge.domain.entity;

import io.specbridge.domain.enums.UserRole;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "chat_messages")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ChatMessage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id", nullable = false)
    private Long storyId;

    @Column(name = "sender_name", nullable = false)
    private String senderName;

    @Enumerated(EnumType.STRING)
    @Column(name = "sender_role", nullable = false)
    private UserRole senderRole;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String content;

    @Column(name = "masked_content", columnDefinition = "TEXT")
    private String maskedContent;

    @Column(name = "extracted_fol")
    private String extractedFol;

    @Column(name = "linked_alert_id")
    private Long linkedAlertId;

    @Column(nullable = false)
    private String channel;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
