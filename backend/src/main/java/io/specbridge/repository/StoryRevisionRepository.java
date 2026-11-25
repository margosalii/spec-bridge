package io.specbridge.repository;

import io.specbridge.domain.entity.StoryRevision;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StoryRevisionRepository extends JpaRepository<StoryRevision, Long> {
    List<StoryRevision> findByStoryIdOrderByRevisionNumberDesc(Long storyId);
}
