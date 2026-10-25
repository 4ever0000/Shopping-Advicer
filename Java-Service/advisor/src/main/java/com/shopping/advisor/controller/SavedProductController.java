package com.shopping.advisor.controller;

import com.shopping.advisor.dto.SaveProductRequestDto;
import com.shopping.advisor.dto.SavedProductResponseDto;
import com.shopping.advisor.model.Category;
import com.shopping.advisor.model.ProductStatus;
import com.shopping.advisor.service.SavedProductService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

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

    // 6. Yadda saxlanılan məhsulu sil
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSavedProduct(@PathVariable Long id) {
        savedProductService.deleteSavedProduct(id);
        return ResponseEntity.noContent().build();
    }
}