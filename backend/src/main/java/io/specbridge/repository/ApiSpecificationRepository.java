package io.specbridge.repository;

import io.specbridge.domain.entity.ApiSpecification;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApiSpecificationRepository extends JpaRepository<ApiSpecification, Long> {
    List<ApiSpecification> findAllByOrderByUploadedAtDesc();
}
