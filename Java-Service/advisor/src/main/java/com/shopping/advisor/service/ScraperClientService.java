package com.shopping.advisor.service;

import com.shopping.advisor.dto.ScraperResponseDto;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ScraperClientService {

    private final RestTemplate restTemplate = new RestTemplate();
    private static final String PYTHON_SEARCH_URL = "http://python-service:8000/search";
    private static final String PYTHON_SCRAPE_URL = "http://python-service:8000/scrape-url";

    public List<ScraperResponseDto> getPricesFromScraper(String keyword, String currentUrl) {

        Map<String, String> requestBody = new HashMap<>();
        requestBody.put("product_name", keyword);
        requestBody.put("productName", keyword);
        requestBody.put("current_url", currentUrl != null ? currentUrl : ""); // Python-a ötürülür

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        HttpEntity<Object> entity = new HttpEntity<>(requestBody, headers);

        try {
            ResponseEntity<List<ScraperResponseDto>> response = restTemplate.exchange(
                    PYTHON_SEARCH_URL,
                    HttpMethod.POST,
                    entity,
                    new ParameterizedTypeReference<List<ScraperResponseDto>>() {
                    });
            return response.getBody();
        } catch (Exception e) {
            System.err.println("[ScraperClient] Python servisi ilə əlaqə xətası: " + e.getMessage());
            return List.of();
        }
    }

    // --- TƏK MƏHSUL LİNKİNİN CARİ QİYMƏTİNİ YOXLA ---
    @SuppressWarnings("unchecked")
    public Map<String, Object> scrapeProductUrl(String productUrl) {
        if (productUrl == null || productUrl.isBlank()) {
            return Map.of();
        }

        Map<String, String> requestBody = new HashMap<>();
        requestBody.put("url", productUrl);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        HttpEntity<Object> entity = new HttpEntity<>(requestBody, headers);

        try {
            Map<String, Object> responseBody = restTemplate.postForObject(
                    PYTHON_SCRAPE_URL,
                    entity,
                    Map.class
            );
            return responseBody != null ? responseBody : Map.of();
        } catch (Exception e) {
            System.err.println("[ScraperClient] URL qiymət yoxlama xətası (" + productUrl + "): " + e.getMessage());
            return Map.of();
        }
    }
}