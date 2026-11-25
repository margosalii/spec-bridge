package io.specbridge.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SemanticExtractionDto {
    private String predicateKey;
    private String folExpression;
    private boolean negated;
    private double confidence;
    private String abducedCustomerAssumption;
    private String customerFriendlyExplanation;
    private String developerTechnicalExplanation;
}
