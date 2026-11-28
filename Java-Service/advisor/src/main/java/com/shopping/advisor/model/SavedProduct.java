package com.shopping.advisor.model;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "saved_products")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SavedProduct {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String customTitle; // İstifadəçinin verdiyi/redaktə etdiyi ad

    @Column(columnDefinition = "TEXT")
    private String imageUrl; // Şəklin URL-i

    @Column(columnDefinition = "TEXT")
    private String sourceUrl; // Məhsulun orijinal səhifə linki

    private BigDecimal price; // O anki qiyməti

    @Column(columnDefinition = "TEXT")
    private String note; // "Niyə almaq istəyirəm?" qeydi

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "category_id")
    private Category category; // Aid olduğu kateqoriya

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ProductStatus status = ProductStatus.WISHLIST; // WISHLIST və ya PURCHASED

    private Integer rating; // 1-5 ulduz arası qiymətləndirmə (Aldıqlarım üçün)

    @Column(columnDefinition = "TEXT")
    private String userReview; // Məhsul haqqında şəxsi rəy/qeyd

    private String tags; // Təqlər (məsələn: "#Bəyəndiklərim, #TövsiyəEdirəm")

    @Column(unique = true)
    private String shareToken; // Rəyi paylaşmaq üçün UUID token

    private Boolean onShelf = false; // Kitab rəfinə əlavə olunub-olunmadığı

    private Integer shelfOrder; // Rəfdəki düzülüş sırası

    private Boolean isDecor = false; // Aksesuar (güldan, Funko Pop və s.) olub-olmadığı


    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        if (this.status == null) {
            this.status = ProductStatus.WISHLIST;
        }
        if (this.shareToken == null) {
            this.shareToken = UUID.randomUUID().toString();
        }
        if (this.onShelf == null) {
            this.onShelf = false;
        }
        if (this.isDecor == null) {
            this.isDecor = false;
        }
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;
}