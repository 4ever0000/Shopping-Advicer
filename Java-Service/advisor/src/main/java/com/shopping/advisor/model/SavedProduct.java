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

    private BigDecimal price; // İlk yadda saxlanıldığı qiymət

    private BigDecimal currentPrice; // Scraper-in tapdığı ən son cari qiymət

    private BigDecimal previousPrice; // Endirimdən əvvəlki son qiymət

    private Integer discountPercent; // Hesablanmış endirim faizi (məs: 20)

    private Boolean priceDropped = false; // Oxunmamış endirim bildirimi varmı?

    private BigDecimal targetPrice; // İstifadəçinin təyin etdiyi hədəf qiymət (opsional)

    private Boolean inStock = true; // Məhsul hazırda mağazada stokda varmı?

    private Boolean notifyWhenInStock = false; // Stokda bitibsə, yenidən satışa çıxanda xəbər verilsinmi?

    private Boolean restocked = false; // Oxunmamış "Stoka düşdü!" bildirimi varmı?

    private String currency; // Valyuta (məs: AZN, TRY, USD)

    private LocalDateTime lastCheckedAt; // Qiymətin son yoxlanılma vaxtı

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
        if (this.priceDropped == null) {
            this.priceDropped = false;
        }
        if (this.inStock == null) {
            this.inStock = true;
        }
        if (this.notifyWhenInStock == null) {
            this.notifyWhenInStock = false;
        }
        if (this.restocked == null) {
            this.restocked = false;
        }
        if (this.currentPrice == null && this.price != null) {
            this.currentPrice = this.price;
        }
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;
}