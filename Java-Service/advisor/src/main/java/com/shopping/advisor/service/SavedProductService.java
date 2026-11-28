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

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
        product.setOnShelf(false);
        product.setIsDecor(false);
        
        SavedProduct saved = savedProductRepository.save(product);
        return mapToDto(saved);
    }

    public List<SavedProductResponseDto> getProductsByStatus(ProductStatus status) {
        return savedProductRepository.findByStatus(status)
                .stream()
                .filter(p -> !Boolean.TRUE.equals(p.getIsDecor()))
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    public List<SavedProductResponseDto> getProductsByCategoryAndStatus(Long categoryId, ProductStatus status) {
        return savedProductRepository.findByCategoryIdAndStatus(categoryId, status)
                .stream()
                .filter(p -> !Boolean.TRUE.equals(p.getIsDecor()))
                .map(this::mapToDto)
                .collect(Collectors.toList());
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

    // --- KİTAB RƏFİ METODLARI ---

    public List<SavedProductResponseDto> getShelfProducts(Long categoryId) {
        List<SavedProduct> items = (categoryId != null)
                ? savedProductRepository.findByCategoryIdAndOnShelfTrueOrderByShelfOrderAscCreatedAtAsc(categoryId)
                : savedProductRepository.findByOnShelfTrueOrderByShelfOrderAscCreatedAtAsc();
        return items.stream().map(this::mapToDto).collect(Collectors.toList());
    }

    @Transactional
    public SavedProductResponseDto toggleShelf(Long id, boolean onShelf) {
        SavedProduct product = savedProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Məhsul tapılmadı ID: " + id));

        product.setOnShelf(onShelf);
        if (onShelf) {
            product.setStatus(ProductStatus.PURCHASED);
            if (product.getShelfOrder() == null) {
                int currentCount = savedProductRepository.findByOnShelfTrueOrderByShelfOrderAscCreatedAtAsc().size();
                product.setShelfOrder(currentCount);
            }
        }
        return mapToDto(savedProductRepository.save(product));
    }

    @Transactional
    public void reorderShelf(List<Long> orderedIds) {
        if (orderedIds == null) return;
        for (int i = 0; i < orderedIds.size(); i++) {
            final int index = i;
            savedProductRepository.findById(orderedIds.get(i)).ifPresent(product -> {
                product.setShelfOrder(index);
                savedProductRepository.save(product);
            });
        }
    }

    // --- DEKOR / AKSESUAR VİTRİN METODLARI ---

    public List<Object> getDecorCatalog() {
        List<Object> catalog = new ArrayList<>();

        catalog.add(Map.of("id", "preset-vase", "title", "Güldan", "assetPath", "images/decor/vase.png", "custom", false));
        catalog.add(Map.of("id", "preset-funko", "title", "Funko Pop", "assetPath", "images/decor/funko.png", "custom", false));
        catalog.add(Map.of("id", "preset-cactus", "title", "Kaktus", "assetPath", "images/decor/cactus.png", "custom", false));
        catalog.add(Map.of("id", "preset-candle", "title", "Şam", "assetPath", "images/decor/candle.png", "custom", false));
        catalog.add(Map.of("id", "preset-globe", "title", "Qlobus", "assetPath", "images/decor/globe.png", "custom", false));
        catalog.add(Map.of("id", "preset-trophy", "title", "Kubok", "assetPath", "images/decor/trophy.png", "custom", false));

        List<SavedProduct> customTemplates = savedProductRepository.findByIsDecorTrueAndOnShelfFalseOrderByCreatedAtDesc();
        for (SavedProduct item : customTemplates) {
            Map<String, Object> map = new HashMap<>();
            map.put("id", item.getId());
            map.put("title", item.getCustomTitle());
            map.put("imageUrl", item.getImageUrl());
            map.put("custom", true);
            catalog.add(map);
        }

        return catalog;
    }

    @Transactional
    public SavedProductResponseDto saveCustomDecorTemplate(String title, String imageUrl) {
        SavedProduct decor = new SavedProduct();
        decor.setCustomTitle((title == null || title.isBlank()) ? "Xüsusi Dekor" : title.trim());
        decor.setImageUrl(imageUrl);
        decor.setStatus(ProductStatus.PURCHASED);
        decor.setIsDecor(true);
        decor.setOnShelf(false);
        return mapToDto(savedProductRepository.save(decor));
    }

    @Transactional
    public SavedProductResponseDto placeDecorOnShelf(String title, String imageUrl, Long categoryId) {
        SavedProduct decor = new SavedProduct();
        decor.setCustomTitle((title == null || title.isBlank()) ? "Dekor" : title.trim());
        decor.setImageUrl(imageUrl);
        decor.setStatus(ProductStatus.PURCHASED);
        decor.setIsDecor(true);
        decor.setOnShelf(true);

        if (categoryId != null) {
            categoryRepository.findById(categoryId).ifPresent(decor::setCategory);
        }

        int currentCount = (categoryId != null)
                ? savedProductRepository.findByCategoryIdAndOnShelfTrueOrderByShelfOrderAscCreatedAtAsc(categoryId).size()
                : savedProductRepository.findByOnShelfTrueOrderByShelfOrderAscCreatedAtAsc().size();
        decor.setShelfOrder(currentCount);

        return mapToDto(savedProductRepository.save(decor));
    }

    public List<Category> getAllCategories() {
        return categoryRepository.findAll();
    }

    public List<SavedProductResponseDto> getProductsByCategory(Long categoryId) {
        return savedProductRepository.findByCategoryId(categoryId)
                .stream()
                .filter(p -> !Boolean.TRUE.equals(p.getIsDecor()))
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    public List<SavedProductResponseDto> getAllSavedProducts() {
        return savedProductRepository.findAll()
                .stream()
                .filter(p -> !Boolean.TRUE.equals(p.getIsDecor()))
                .map(this::mapToDto)
                .collect(Collectors.toList());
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
        dto.setOnShelf(product.getOnShelf());
        dto.setShelfOrder(product.getShelfOrder());
        dto.setIsDecor(product.getIsDecor());

        if (product.getCategory() != null) {
            dto.setCategoryName(product.getCategory().getName());
            dto.setCategoryId(product.getCategory().getId());
        }
        return dto;
    }
}