package com.shopping.advisor.service;

import com.shopping.advisor.model.ProductStatus;
import com.shopping.advisor.model.SavedProduct;
import com.shopping.advisor.repository.SavedProductRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Service
public class PriceTrackerService {

    private final SavedProductRepository savedProductRepository;
    private final ScraperClientService scraperClientService;
    private final SavedProductService savedProductService;

    public PriceTrackerService(
            SavedProductRepository savedProductRepository,
            ScraperClientService scraperClientService,
            SavedProductService savedProductService) {
        this.savedProductRepository = savedProductRepository;
        this.scraperClientService = scraperClientService;
        this.savedProductService = savedProductService;
    }

    // Hər 4 saatdan bir avtomatik işləyir (tətbiq açılandan 2 dəqiqə sonra ilk yoxlamanı edir)
    @Scheduled(initialDelay = 120000, fixedRate = 14400000)
    public void scheduledPriceCheck() {
        checkAllWishlistPrices();
    }

    public int checkAllWishlistPrices() {
        List<SavedProduct> wishlistItems = savedProductRepository.findByStatusAndIsDecorFalse(ProductStatus.WISHLIST);
        int notifiedCount = 0;

        for (SavedProduct item : wishlistItems) {
            if (item.getSourceUrl() == null || item.getSourceUrl().isBlank()) {
                continue;
            }

            Map<String, Object> result = scraperClientService.scrapeProductUrl(item.getSourceUrl());
            if (result.isEmpty()) {
                continue;
            }

            try {
                boolean inStock = result.get("in_stock") == null || Boolean.parseBoolean(result.get("in_stock").toString());
                BigDecimal latestPrice = result.get("price") != null
                        ? new BigDecimal(result.get("price").toString())
                        : null;

                // Əgər stokda olduğu halda qiymət oxuna bilməyibsə (bloklanma və s.), bu dövrü keç
                if (latestPrice == null && inStock) {
                    continue;
                }

                String currency = result.get("currency") != null
                        ? result.get("currency").toString()
                        : item.getCurrency();

                boolean triggered = savedProductService.applyPriceCheckResult(item.getId(), latestPrice, currency, inStock);
                if (triggered) {
                    notifiedCount++;
                }
            } catch (Exception e) {
                System.err.println("[PriceTracker] Qiymət/stok emalı xətası ID=" + item.getId() + ": " + e.getMessage());
            }
        }
        return notifiedCount;
    }
}