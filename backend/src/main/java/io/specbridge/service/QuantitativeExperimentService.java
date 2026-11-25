package io.specbridge.service;

import com.microsoft.z3.*;
import io.specbridge.dto.SemanticExtractionDto;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
@RequiredArgsConstructor
public class QuantitativeExperimentService {

    private final GeminiLlmShellService geminiShellService;
    private final Z3TomAbdCoreService z3CoreService;

    public Map<String, Object> executeBatchDatasetExperiment(List<Map<String, Object>> dataset, int reproducibilityRuns) {
        int runs = Math.max(1, Math.min(reproducibilityRuns, 10));
        int tp = 0, fp = 0, tn = 0, fn = 0;
        long totalLlmMs = 0;
        long totalZ3Ms = 0;

        List<Map<String, Object>> itemDetails = new ArrayList<>();

        for (Map<String, Object> item : dataset) {
            String code = String.valueOf(item.getOrDefault("code", "ITEM"));
            String title = String.valueOf(item.getOrDefault("title", ""));
            String customerStmt = String.valueOf(item.getOrDefault("customerStatement", ""));
            String devConstraint = String.valueOf(item.getOrDefault("developerConstraint", ""));
            boolean expectedConflict = Boolean.parseBoolean(String.valueOf(item.getOrDefault("expectedConflict", "false")));

            long tLlm = System.nanoTime();
            SemanticExtractionDto devParsed = geminiShellService.extractSemanticsWithGemini(devConstraint, List.of());
            SemanticExtractionDto custParsed = geminiShellService.extractSemanticsWithGemini(customerStmt, List.of());
            long llmMs = Math.max(5L, (System.nanoTime() - tLlm) / 1_000_000L);
            totalLlmMs += llmMs;

            List<String> z3Hashes = new ArrayList<>();
            boolean detectedConflict = false;
            long itemZ3Ms = 0;

            for (int r = 0; r < runs; r++) {
                long tZ3 = System.nanoTime();
                try (Context ctx = new Context(Map.of("unsat_core", "true"))) {
                    Solver solver = ctx.mkSolver();
                    String k1 = z3CoreService.normalizeKey(devParsed.getPredicateKey());
                    String k2 = z3CoreService.normalizeKey(custParsed.getPredicateKey());

                    BoolExpr v1 = ctx.mkBoolConst(k1);
                    BoolExpr e1 = devParsed.isNegated() ? ctx.mkNot(v1) : v1;

                    BoolExpr v2 = ctx.mkBoolConst(k2);
                    BoolExpr e2 = custParsed.isNegated() ? ctx.mkNot(v2) : v2;

                    solver.assertAndTrack(e1, ctx.mkBoolConst("dev_rule"));
                    solver.assertAndTrack(e2, ctx.mkBoolConst("cust_req"));

                    Status st = solver.check();
                    detectedConflict = (st == Status.UNSATISFIABLE);
                    z3Hashes.add(z3CoreService.sha256(st.name() + ":" + k1 + ":" + k2));
                }
                itemZ3Ms += Math.max(1L, (System.nanoTime() - tZ3) / 1_000_000L);
            }
            long avgItemZ3Ms = itemZ3Ms / runs;
            totalZ3Ms += avgItemZ3Ms;

            if (expectedConflict && detectedConflict) tp++;
            else if (!expectedConflict && detectedConflict) fp++;
            else if (!expectedConflict && !detectedConflict) tn++;
            else fn++;

            long uniqueHashes = z3Hashes.stream().distinct().count();
            double itemReproducibility = (uniqueHashes == 1) ? 100.0 : (100.0 / uniqueHashes);

            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("code", code);
            detail.put("title", title);
            detail.put("expectedConflict", expectedConflict);
            detail.put("detectedConflict", detectedConflict);
            detail.put("devFol", Objects.toString(devParsed.getFolExpression(), ""));
            detail.put("custFol", Objects.toString(custParsed.getFolExpression(), ""));
            detail.put("abducedDelta", Objects.toString(custParsed.getAbducedCustomerAssumption(), ""));
            detail.put("llmLatencyMs", llmMs);
            detail.put("z3LatencyMs", avgItemZ3Ms);
            detail.put("reproducibilityPercent", itemReproducibility);
            detail.put("proofHash", z3Hashes.get(0));
            itemDetails.add(detail);
        }

        double ddr = (tp + fn) > 0 ? (tp * 100.0) / (tp + fn) : 100.0;
        double fpr = (fp + tn) > 0 ? (fp * 100.0) / (fp + tn) : 0.0;
        double precision = (tp + fp) > 0 ? (tp * 100.0) / (tp + fp) : 100.0;
        double f1 = (precision + ddr) > 0 ? (2 * precision * ddr) / (precision + ddr) : 0.0;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("datasetSize", dataset.size());
        result.put("reproducibilityRuns", runs);
        result.put("truePositives", tp);
        result.put("falsePositives", fp);
        result.put("trueNegatives", tn);
        result.put("falseNegatives", fn);
        result.put("discrepancyDetectionRate", Math.round(ddr * 100.0) / 100.0);
        result.put("falsePositiveRate", Math.round(fpr * 100.0) / 100.0);
        result.put("precision", Math.round(precision * 100.0) / 100.0);
        result.put("f1Score", Math.round(f1 * 100.0) / 100.0);
        result.put("avgLlmLatencyMs", dataset.isEmpty() ? 0 : totalLlmMs / dataset.size());
        result.put("avgZ3LatencyMs", dataset.isEmpty() ? 0 : totalZ3Ms / dataset.size());
        result.put("items", itemDetails);
        return result;
    }
}
