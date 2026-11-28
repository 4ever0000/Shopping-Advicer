package com.shopping.advisor.controller;

import com.shopping.advisor.dto.SaveProductRequestDto;
import com.shopping.advisor.dto.SavedProductResponseDto;
import com.shopping.advisor.model.Category;
import com.shopping.advisor.model.PriceHistory;
import com.shopping.advisor.model.ProductStatus;
import com.shopping.advisor.service.SavedProductService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/saved-products")
@CrossOrigin(origins = "*") // Chrome Extension üçün CORS icazəsi
public class SavedProductController {

    private final SavedProductService savedProductService;

    public SavedProductController(SavedProductService savedProductService) {
        this.savedProductService = savedProductService;
    }

    // 1. Yeni məhsul yadda saxla
    @PostMapping
    public ResponseEntity<SavedProductResponseDto> saveProduct(@RequestBody SaveProductRequestDto dto) {
        return ResponseEntity.ok(savedProductService.saveProduct(dto));
    }

    // 2. Bütün kateqoriyaları gətir
    @GetMapping("/categories")
    public ResponseEntity<List<Category>> getAllCategories() {
        return ResponseEntity.ok(savedProductService.getAllCategories());
    }

    // 3. Məhsulları statusa və ya kateqoriyaya görə süzgəcdən keçirib gətir
    @GetMapping
    public ResponseEntity<List<SavedProductResponseDto>> getSavedProducts(
            @RequestParam(required = false) ProductStatus status,
            @RequestParam(required = false) Long categoryId) {

        if (categoryId != null && status != null) {
            return ResponseEntity.ok(savedProductService.getProductsByCategoryAndStatus(categoryId, status));
        } else if (status != null) {
            return ResponseEntity.ok(savedProductService.getProductsByStatus(status));
        } else if (categoryId != null) {
            return ResponseEntity.ok(savedProductService.getProductsByCategory(categoryId));
        }
        return ResponseEntity.ok(savedProductService.getAllSavedProducts());
    }

    // 4. Məhsulun statusunu yenilə (WISHLIST <-> PURCHASED)
    @PatchMapping("/{id}/status")
    public ResponseEntity<SavedProductResponseDto> updateStatus(
            @PathVariable Long id,
            @RequestParam ProductStatus status) {
        return ResponseEntity.ok(savedProductService.updateProductStatus(id, status));
    }

    // 5. Aldıqlarım üçün ulduz, rəy və təqləri yenilə
    @PutMapping("/{id}/review")
    public ResponseEntity<SavedProductResponseDto> updateReview(
            @PathVariable Long id,
            @RequestParam(required = false) Integer rating,
            @RequestParam(required = false) String userReview,
            @RequestParam(required = false) String tags) {
        return ResponseEntity.ok(savedProductService.updateReview(id, rating, userReview, tags));
    }

    // 6. Rəfdəki kitabları sırasına görə gətir
    @GetMapping("/shelf")
    public ResponseEntity<List<SavedProductResponseDto>> getShelfProducts(
            @RequestParam(required = false) Long categoryId) {
        return ResponseEntity.ok(savedProductService.getShelfProducts(categoryId));
    }

    // 7. Məhsulu rəfə qoy və ya rəfdən çıxar
    @PatchMapping("/{id}/shelf")
    public ResponseEntity<SavedProductResponseDto> toggleShelf(
            @PathVariable Long id,
            @RequestParam boolean onShelf) {
        return ResponseEntity.ok(savedProductService.toggleShelf(id, onShelf));
    }

    // 8. Rəfdəki kitabların düzülüş sırasını yenilə
    @PutMapping("/shelf/reorder")
    public ResponseEntity<Void> reorderShelf(@RequestBody List<Long> orderedIds) {
        savedProductService.reorderShelf(orderedIds);
        return ResponseEntity.ok().build();
    }

    // 9. Yadda saxlanılan məhsulu sil
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSavedProduct(@PathVariable Long id) {
        savedProductService.deleteSavedProduct(id);
        return ResponseEntity.noContent().build();
    }

    // 10. Vitrin üçün hazır və istifadəçinin yüklədiyi dekorları gətir
    @GetMapping("/decor/catalog")
    public ResponseEntity<?> getDecorCatalog() {
        return ResponseEntity.ok(savedProductService.getDecorCatalog());
    }

    // 11. İstifadəçinin öz şəklini vitrinə aksesuar kimi əlavə etməsi
    @PostMapping("/decor/custom")
    public ResponseEntity<SavedProductResponseDto> saveCustomDecor(@RequestBody java.util.Map<String, String> body) {
        return ResponseEntity.ok(
                savedProductService.saveCustomDecorTemplate(body.get("title"), body.get("imageUrl"))
        );
    }

    // 12. Seçilmiş dekoru kitab rəfinə yerləşdir
    @PostMapping("/decor/place")
    public ResponseEntity<SavedProductResponseDto> placeDecorOnShelf(@RequestBody java.util.Map<String, Object> body) {
        String title = (String) body.get("title");
        String imageUrl = (String) body.get("imageUrl");
        Long categoryId = body.get("categoryId") != null ? Long.valueOf(body.get("categoryId").toString()) : null;
        return ResponseEntity.ok(savedProductService.placeDecorOnShelf(title, imageUrl, categoryId));
    }

    // --- 13-16. ENDİRİM VƏ STOK BİLDİRİŞİ ENDPOINT-LƏRİ ---

    // Endirimə düşən və ya stoka qayıdan məhsulların siyahısı
    @GetMapping("/discounts")
    public ResponseEntity<List<SavedProductResponseDto>> getDiscountedWishlist() {
        return ResponseEntity.ok(savedProductService.getPriceDrops());
    }

    // Oxunmamış endirim/stok bildirişlərinin sayı
    @GetMapping("/discounts/count")
    public ResponseEntity<?> getDiscountCount() {
        return ResponseEntity.ok(Map.of("count", savedProductService.getUnreadDiscountCount()));
    }

    // Tək məhsulun bildirişini bağla (oxundu et)
    @PatchMapping("/{id}/dismiss-alert")
    public ResponseEntity<SavedProductResponseDto> dismissAlert(@PathVariable Long id) {
        return ResponseEntity.ok(savedProductService.dismissPriceAlert(id));
    }

    // Bütün bildirişləri bağla
    @PatchMapping("/dismiss-all-alerts")
    public ResponseEntity<Void> dismissAllAlerts() {
        savedProductService.dismissAllPriceAlerts();
        return ResponseEntity.ok().build();
    }

    // --- 17-18. HƏDƏF QİYMƏT, STOK İZLƏMƏ VƏ QİYMƏT TARİXÇƏSİ ---

    // Hədəf qiyməti və ya "Stoka düşəndə xəbər ver" seçimini yenilə
    @PatchMapping("/{id}/alert-settings")
    public ResponseEntity<SavedProductResponseDto> updateAlertSettings(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        BigDecimal targetPrice = (body.get("targetPrice") != null && !body.get("targetPrice").toString().isBlank())
                ? new BigDecimal(body.get("targetPrice").toString())
                : null;
        Boolean notifyWhenInStock = body.get("notifyWhenInStock") != null
                ? Boolean.valueOf(body.get("notifyWhenInStock").toString())
                : null;
        return ResponseEntity.ok(savedProductService.updateAlertSettings(id, targetPrice, notifyWhenInStock));
    }

    // Məhsulun qiymət tarixçəsini gətir (qrafik və saxta endirim filtri üçün)
    @GetMapping("/{id}/price-history")
    public ResponseEntity<List<PriceHistory>> getPriceHistory(@PathVariable Long id) {
        return ResponseEntity.ok(savedProductService.getPriceHistory(id));
    }
}