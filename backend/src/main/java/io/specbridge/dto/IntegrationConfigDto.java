package io.specbridge.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

public class IntegrationConfigDto {
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class GeminiConfig {
        private String apiKey;
        private String model;
        private boolean piiMasking;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class JiraConfig {
        private String baseUrl;
        private String email;
        private String apiToken;
        private String projectKey;
    }
}
