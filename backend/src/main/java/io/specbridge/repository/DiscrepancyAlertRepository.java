package io.specbridge.repository;

import io.specbridge.domain.entity.DiscrepancyAlert;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DiscrepancyAlertRepository extends JpaRepository<DiscrepancyAlert, Long> {
    List<DiscrepancyAlert> findByStoryIdOrderByDetectedAtDesc(Long storyId);
}
