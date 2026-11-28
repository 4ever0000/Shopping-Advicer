package com.shopping.advisor.dto;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.shopping.advisor.model.ProductStatus;

@Data
public class SavedProductResponseDto {
    private Long id;
    private String customTitle;
    private String imageUrl;
    private String sourceUrl;
    private BigDecimal price;
    private String note;
    private String categoryName;
    private Long categoryId;
    private LocalDateTime createdAt;

    private ProductStatus status;
    private Integer rating;
    private String userReview;
    private String tags;
    private String shareToken;
    private Boolean onShelf;
    private Integer shelfOrder;
    private Boolean isDecor;
}