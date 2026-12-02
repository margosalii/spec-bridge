package io.specbridge.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.specbridge.domain.entity.ContextBelief;
import io.specbridge.dto.IntegrationConfigDto;
import io.specbridge.dto.SemanticExtractionDto;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
public class GeminiLlmShellService {

    @Value("${integration.gemini.api-key:}")
    private String initialApiKey;

    @Value("${integration.gemini.model:gemini-3.8-flash}")
    private String initialModel;

    @Value("${integration.gemini.base-url:https://generativelanguage.googleapis.com/v1beta/models}")
    private String baseUrl;

    @Value("${integration.gemini.pii-masking:true}")
    private boolean initialPiiMasking;

    private IntegrationConfigDto.GeminiConfig config;
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final Pattern EMAIL_RX = Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");
    private static final Pattern SECRET_RX = Pattern.compile("\\b(?:AIza[0-9A-Za-z-_]{25,}|sk-[a-zA-Z0-9]{16,})\\b");
    private static final Pattern NDA_RX = Pattern.compile("(?:ТОВ|ФОП|ПАТ|Inc\\.|Ltd\\.)\\s+[«\"']?[А-ЯІЇЄҐA-Z][а-яіїєґa-zA-Z0-9\\s.-]{2,25}[»\"']?");

    @PostConstruct
    public void init() {
        this.config = new IntegrationConfigDto.GeminiConfig(initialApiKey, initialModel, initialPiiMasking);
    }

    public IntegrationConfigDto.GeminiConfig getConfig() {
        return config;
    }

    public IntegrationConfigDto.GeminiConfig updateConfig(IntegrationConfigDto.GeminiConfig updated) {
        if (updated.getApiKey() != null) config.setApiKey(updated.getApiKey().trim());
        if (updated.getModel() != null && !updated.getModel().isBlank()) config.setModel(updated.getModel().trim());
        config.setPiiMasking(updated.isPiiMasking());
        return config;
    }

    public String maskSensitive(String text) {
        if (!config.isPiiMasking() || text == null) return text;
        Map<String, String> tokens = new LinkedHashMap<>();
        String res = replaceRx(text, EMAIL_RX, "EMAIL", tokens);
        res = replaceRx(res, SECRET_RX, "API_SECRET", tokens);
        res = replaceRx(res, NDA_RX, "ORG_NDA", tokens);
        return res;
    }

    private String replaceRx(String input, Pattern pattern, String prefix, Map<String, String> tokens) {
        Matcher m = pattern.matcher(input);
        StringBuffer sb = new StringBuffer();
        int i = 1;
        while (m.find()) {
            String tag = "[" + prefix + "_" + i++ + "]";
            tokens.put(tag, m.group());
            m.appendReplacement(sb, Matcher.quoteReplacement(tag));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    public SemanticExtractionDto extractSemanticsWithGemini(String utterance, List<ContextBelief> technicalContext) {
        String apiKey = config.getApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Google Gemini API Key не вказано. Додайте ключ у розділі «Підключення та API».");
        }

        String techSummary = technicalContext.stream()
                .map(b -> "- [" + b.getPredicateKey() + "] " + b.getFolExpression() + " (" + b.getSourceText() + ")")
                .collect(Collectors.joining("\n"));

        String prompt = "Ти - семантичний парсер у системі узгодження вимог SpecBridge.\n"
                + "Переклади висловлювання учасника у формальний предикат логіки першого порядку (FOL) "
                + "та перевір, чи конфліктує воно з технічним контекстом розробника (M_Developer, вилученим із OpenAPI / інваріантів).\n\n"
                + "Наявний технічний контекст розробника (M_Developer):\n"
                + (techSummary.isEmpty() ? "(поки порожньо)" : techSummary) + "\n\n"
                + "Нове висловлювання учасника:\n" + utterance + "\n\n"
                + "ВАЖЛИВО: Якщо висловлювання суперечить одному з технічних предикатів у M_Developer, "
                + "вкажи у полі predicateKey ТОЧНО той самий predicateKey технічного предиката, а у полі negated встанови протилежне булеве значення.\n"
                + "Поверни ВИНЯТКОВО валідний JSON без markdown-обгорток із полями:\n"
                + "{\n"
                + "  \"predicateKey\": \"канонічний_ключ_сутності_або_дії_латиницею\",\n"
                + "  \"folExpression\": \"формула логіки першого порядку\",\n"
                + "  \"negated\": true або false,\n"
                + "  \"confidence\": число від 0.0 до 1.0,\n"
                + "  \"abducedCustomerAssumption\": \"приховане хибне припущення автора (метод TomAbd), якщо є конфлікт, або порожній рядок\",\n"
                + "  \"customerFriendlyExplanation\": \"пояснення простою бізнес-мовою для замовника\",\n"
                + "  \"developerTechnicalExplanation\": \"технічне пояснення для розробника з посиланням на ендпоінти та FOL\"\n"
                + "}";

        String endpoint = baseUrl + "/" + config.getModel() + ":generateContent?key=" + apiKey;

        Map<String, Object> requestBody = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of(
                        "temperature", 0.0,
                        "responseMimeType", "application/json"
                )
        );

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        try {
            ResponseEntity<String> response = restTemplate.postForEntity(endpoint, new HttpEntity<>(requestBody, headers), String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            String jsonText = root.path("candidates").get(0)
                    .path("content").path("parts").get(0)
                    .path("text").asText().trim();

            if (jsonText.startsWith("```")) {
                jsonText = jsonText.replaceAll("^```(?:json)?", "").replaceAll("```$", "").trim();
            }
            return objectMapper.readValue(jsonText, SemanticExtractionDto.class);
        } catch (Exception e) {
            log.error("Gemini API error: {}", e.getMessage());
            throw new RuntimeException("Помилка виклику Google Gemini API: " + e.getMessage(), e);
        }
    }
}
