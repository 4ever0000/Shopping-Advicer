package com.shopping.advisor.service;

import com.shopping.advisor.dto.SaveProductRequestDto;
import com.shopping.advisor.dto.SavedProductResponseDto;
import com.shopping.advisor.model.Category;
import com.shopping.advisor.model.ProductStatus;
import com.shopping.advisor.model.SavedProduct;
import com.shopping.advisor.repository.CategoryRepository;
import com.shopping.advisor.repository.SavedProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class SavedProductService {

    private final SavedProductRepository savedProductRepository;
    private final CategoryRepository categoryRepository;

    public SavedProductService(SavedProductRepository savedProductRepository, CategoryRepository categoryRepository) {
        this.savedProductRepository = savedProductRepository;
        this.categoryRepository = categoryRepository;
    }

    @Transactional
    public SavedProductResponseDto saveProduct(SaveProductRequestDto dto) {
        String catName = (dto.getCategoryName() == null || dto.getCategoryName().isBlank()) 
                ? "Ümumi" 
                : dto.getCategoryName().trim();

        Category category = categoryRepository.findByNameIgnoreCase(catName)
                .orElseGet(() -> categoryRepository.save(new Category(catName)));

        SavedProduct product = new SavedProduct();
        product.setCustomTitle(dto.getCustomTitle());
        product.setImageUrl(dto.getImageUrl());
        product.setSourceUrl(dto.getSourceUrl());
        product.setPrice(dto.getPrice());
        product.setNote(dto.getNote());
        product.setCategory(category);

        
        product.setStatus(dto.getStatus() != null ? dto.getStatus() : ProductStatus.WISHLIST);
        product.setRating(dto.getRating());
        product.setUserReview(dto.getUserReview());
        product.setTags(dto.getTags());
        product.setShareToken(UUID.randomUUID().toString());
        
        SavedProduct saved = savedProductRepository.save(product);
        return mapToDto(saved);
    }

    
    public List<SavedProductResponseDto> getProductsByStatus(ProductStatus status) {
        return savedProductRepository.findByStatus(status)
                .stream().map(this::mapToDto).collect(Collectors.toList());
    }

   
    public List<SavedProductResponseDto> getProductsByCategoryAndStatus(Long categoryId, ProductStatus status) {
        return savedProductRepository.findByCategoryIdAndStatus(categoryId, status)
                .stream().map(this::mapToDto).collect(Collectors.toList());
    }

    
    @Transactional
    public SavedProductResponseDto updateProductStatus(Long id, ProductStatus newStatus) {
        SavedProduct product = savedProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Məhsul tapılmadı ID: " + id));
        product.setStatus(newStatus);
        return mapToDto(savedProductRepository.save(product));
    }

    
    @Transactional
    public SavedProductResponseDto updateReview(Long id, Integer rating, String userReview, String tags) {
        SavedProduct product = savedProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Məhsul tapılmadı ID: " + id));
        
        if (rating != null) product.setRating(rating);
        if (userReview != null) product.setUserReview(userReview);
        if (tags != null) product.setTags(tags);
        product.setStatus(ProductStatus.PURCHASED); // Yorum yapıldıysa otomatik PURCHASED olur

        return mapToDto(savedProductRepository.save(product));
    }

    public List<Category> getAllCategories() {
        return categoryRepository.findAll();
    }

    public List<SavedProductResponseDto> getProductsByCategory(Long categoryId) {
        return savedProductRepository.findByCategoryId(categoryId)
                .stream().map(this::mapToDto).collect(Collectors.toList());
    }

    public List<SavedProductResponseDto> getAllSavedProducts() {
        return savedProductRepository.findAll()
                .stream().map(this::mapToDto).collect(Collectors.toList());
    }

    @Transactional
    public void deleteSavedProduct(Long id) {
        savedProductRepository.deleteById(id);
    }

    private SavedProductResponseDto mapToDto(SavedProduct product) {
        SavedProductResponseDto dto = new SavedProductResponseDto();
        dto.setId(product.getId());
        dto.setCustomTitle(product.getCustomTitle());
        dto.setImageUrl(product.getImageUrl());
        dto.setSourceUrl(product.getSourceUrl());
        dto.setPrice(product.getPrice());
        dto.setNote(product.getNote());
        dto.setCreatedAt(product.getCreatedAt());

       
        dto.setStatus(product.getStatus());
        dto.setRating(product.getRating());
        dto.setUserReview(product.getUserReview());
        dto.setTags(product.getTags());
        dto.setShareToken(product.getShareToken());
      

        if (product.getCategory() != null) {
            dto.setCategoryName(product.getCategory().getName());
            dto.setCategoryId(product.getCategory().getId());
        }
        return dto;
    }
}