package com.shopping.advisor.repository;

import com.shopping.advisor.model.ProductStatus;
import com.shopping.advisor.model.SavedProduct;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SavedProductRepository extends JpaRepository<SavedProduct, Long> {
    List<SavedProduct> findByCategoryId(Long categoryId);
    List<SavedProduct> findByCategoryNameIgnoreCase(String categoryName);
    List<SavedProduct> findByStatus(ProductStatus status);
    List<SavedProduct> findByCategoryIdAndStatus(Long categoryId, ProductStatus status);
    List<SavedProduct> findByOnShelfTrueOrderByShelfOrderAscCreatedAtAsc();
    List<SavedProduct> findByCategoryIdAndOnShelfTrueOrderByShelfOrderAscCreatedAtAsc(Long categoryId);
    List<SavedProduct> findByIsDecorTrueAndOnShelfFalseOrderByCreatedAtDesc();

    List<SavedProduct> findByStatusAndIsDecorFalse(ProductStatus status);
    List<SavedProduct> findByStatusAndPriceDroppedTrueAndIsDecorFalse(ProductStatus status);
    long countByStatusAndPriceDroppedTrueAndIsDecorFalse(ProductStatus status);
}