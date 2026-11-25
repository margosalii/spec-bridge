package io.specbridge.repository;

import io.specbridge.domain.entity.AuditRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AuditRecordRepository extends JpaRepository<AuditRecord, Long> {
    List<AuditRecord> findAllByOrderByCreatedAtDesc();
}
