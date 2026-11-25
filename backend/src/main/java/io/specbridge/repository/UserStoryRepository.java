package io.specbridge.repository;

import io.specbridge.domain.entity.UserStory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserStoryRepository extends JpaRepository<UserStory, Long> {
    Optional<UserStory> findByJiraIssueKey(String jiraIssueKey);
}
