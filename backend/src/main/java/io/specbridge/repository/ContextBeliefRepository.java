package io.specbridge.repository;

import io.specbridge.domain.entity.ContextBelief;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface ContextBeliefRepository extends JpaRepository<ContextBelief, Long> {
    @Query("SELECT b FROM ContextBelief b WHERE b.storyId = :storyId OR b.globalInvariant = true ORDER BY b.createdAt ASC")
    List<ContextBelief> findApplicableBeliefs(Long storyId);
}
