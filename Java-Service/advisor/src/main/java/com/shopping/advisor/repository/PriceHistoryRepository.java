package com.shopping.advisor.repository;

import com.shopping.advisor.model.PriceHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PriceHistoryRepository extends JpaRepository<PriceHistory, Long> {
    List<PriceHistory> findBySavedProductIdOrderByCheckedAtAsc(Long savedProductId);
    void deleteBySavedProductId(Long savedProductId);
}