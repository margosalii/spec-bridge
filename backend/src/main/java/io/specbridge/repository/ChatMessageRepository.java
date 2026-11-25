package io.specbridge.repository;

import io.specbridge.domain.entity.ChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findByStoryIdOrderByCreatedAtAsc(Long storyId);
}
