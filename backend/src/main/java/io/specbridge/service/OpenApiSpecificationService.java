package io.specbridge.service;

import io.specbridge.domain.entity.ApiSpecification;
import io.specbridge.domain.entity.AuditRecord;
import io.specbridge.domain.entity.ContextBelief;
import io.specbridge.domain.enums.BeliefStatus;
import io.specbridge.domain.enums.UserRole;
import io.specbridge.repository.ApiSpecificationRepository;
import io.specbridge.repository.AuditRecordRepository;
import io.specbridge.repository.ContextBeliefRepository;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.PathItem;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.parser.OpenAPIV3Parser;
import io.swagger.v3.parser.core.models.SwaggerParseResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class OpenApiSpecificationService {

    private final ApiSpecificationRepository specRepository;
    private final ContextBeliefRepository beliefRepository;
    private final AuditRecordRepository auditRepository;
    private final Z3TomAbdCoreService z3CoreService;

    @Transactional
    public Map<String, Object> importOpenApiYaml(String rawYaml, String uploadedBy) {
        long t0 = System.nanoTime();
        SwaggerParseResult parseResult = new OpenAPIV3Parser().readContents(rawYaml, null, null);
        OpenAPI openAPI = parseResult.getOpenAPI();
        if (openAPI == null) {
            throw new IllegalArgumentException("Не вдалося розпарсити OpenAPI специфікацію: " + parseResult.getMessages());
        }

        String title = (openAPI.getInfo() != null && openAPI.getInfo().getTitle() != null)
                ? openAPI.getInfo().getTitle()
                : "API Specification";
        String version = (openAPI.getInfo() != null && openAPI.getInfo().getVersion() != null)
                ? openAPI.getInfo().getVersion()
                : "1.0.0";

        ApiSpecification savedSpec = specRepository.save(ApiSpecification.builder()
                .title(title)
                .version(version)
                .rawYaml(rawYaml)
                .extractedConstraintsCount(0)
                .uploadedBy(uploadedBy)
                .uploadedAt(Instant.now())
                .build());

        List<ContextBelief> extractedBeliefs = new ArrayList<>();

        if (openAPI.getPaths() != null) {
            for (Map.Entry<String, PathItem> pathEntry : openAPI.getPaths().entrySet()) {
                String path = pathEntry.getKey();
                PathItem item = pathEntry.getValue();

                extractOperationConstraint(savedSpec.getId(), "GET", path, item.getGet(), extractedBeliefs);
                extractOperationConstraint(savedSpec.getId(), "POST", path, item.getPost(), extractedBeliefs);
                extractOperationConstraint(savedSpec.getId(), "PUT", path, item.getPut(), extractedBeliefs);
                extractOperationConstraint(savedSpec.getId(), "PATCH", path, item.getPatch(), extractedBeliefs);
                extractOperationConstraint(savedSpec.getId(), "DELETE", path, item.getDelete(), extractedBeliefs);
            }
        }

        beliefRepository.saveAll(extractedBeliefs);
        savedSpec.setExtractedConstraintsCount(extractedBeliefs.size());
        specRepository.save(savedSpec);

        long elapsedMs = Math.max(2L, (System.nanoTime() - t0) / 1_000_000L);
        auditRepository.save(AuditRecord.builder()
                .pipelineStage("OPENAPI_SPEC_IMPORT")
                .actor(uploadedBy)
                .inputData("OpenAPI: " + title + " v" + version)
                .outputData("Вилучено " + extractedBeliefs.size() + " технічних інваріантів у контекст розробника")
                .latencyMs(elapsedMs)
                .sha256Hash(z3CoreService.sha256(rawYaml))
                .createdAt(Instant.now())
                .build());

        return Map.of(
                "specification", savedSpec,
                "extractedBeliefs", extractedBeliefs
        );
    }

    private void extractOperationConstraint(
            Long specId,
            String method,
            String path,
            Operation op,
            List<ContextBelief> sink
    ) {
        if (op == null) return;
        String summary = op.getSummary() != null ? op.getSummary() : "";
        String desc = op.getDescription() != null ? op.getDescription() : "";
        String combined = (summary + " " + desc).trim();
        String normKey = (method + "_" + path).replaceAll("[^a-zA-Z0-9]", "_");

        boolean has409 = op.getResponses() != null && op.getResponses().containsKey("409");
        boolean isForbiddenOrBlocked = combined.toLowerCase().contains("заблокован")
                || combined.toLowerCase().contains("заборонено")
                || combined.toLowerCase().contains("не підтримується")
                || combined.toLowerCase().contains("неможлив")
                || combined.toLowerCase().contains("blocked")
                || combined.toLowerCase().contains("forbidden")
                || has409;

        String fol = (isForbiddenOrBlocked ? "¬" : "") + "api_capability(" + method + ", '" + path + "')";
        sink.add(ContextBelief.builder()
                .specId(specId)
                .contextOwner(UserRole.DEVELOPER)
                .predicateKey(normKey)
                .folExpression(fol)
                .sourceText("[" + method + " " + path + "] " + combined)
                .status(BeliefStatus.ACTIVE)
                .confidence(1.0)
                .globalInvariant(true)
                .createdAt(Instant.now())
                .build());

        if (op.getRequestBody() != null && op.getRequestBody().getContent() != null) {
            op.getRequestBody().getContent().forEach((mediaType, mediaObj) -> {
                Schema<?> schema = mediaObj.getSchema();
                if (schema != null && schema.getProperties() != null) {
                    schema.getProperties().forEach((propName, propSchema) -> {
                        if (Boolean.TRUE.equals(propSchema.getReadOnly())) {
                            sink.add(ContextBelief.builder()
                                    .specId(specId)
                                    .contextOwner(UserRole.DEVELOPER)
                                    .predicateKey("readonly_" + propName)
                                    .folExpression("¬mutable_field('" + path + "', '" + propName + "')")
                                    .sourceText("Поле '" + propName + "' у " + method + " " + path + " має атрибут readOnly: true")
                                    .status(BeliefStatus.ACTIVE)
                                    .confidence(1.0)
                                    .globalInvariant(true)
                                    .createdAt(Instant.now())
                                    .build());
                        }
                        if (propSchema.getEnum() != null && !propSchema.getEnum().isEmpty()) {
                            sink.add(ContextBelief.builder()
                                    .specId(specId)
                                    .contextOwner(UserRole.DEVELOPER)
                                    .predicateKey("enum_" + propName)
                                    .folExpression("allowed_values('" + propName + "', " + propSchema.getEnum() + ")")
                                    .sourceText("Дозволені значення '" + propName + "': " + propSchema.getEnum())
                                    .status(BeliefStatus.ACTIVE)
                                    .confidence(1.0)
                                    .globalInvariant(true)
                                    .createdAt(Instant.now())
                                    .build());
                        }
                    });
                }
            });
        }
    }
}
