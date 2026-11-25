package io.specbridge.domain.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "api_specifications")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApiSpecification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String version;

    @Column(name = "raw_yaml", columnDefinition = "LONGTEXT", nullable = false)
    private String rawYaml;

    @Column(name = "extracted_constraints_count", nullable = false)
    private int extractedConstraintsCount;

    @Column(name = "uploaded_by", nullable = false)
    private String uploadedBy;

    @Column(name = "uploaded_at", nullable = false)
    private Instant uploadedAt;
}
