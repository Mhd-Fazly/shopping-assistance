package com.shopping.repository;

import com.shopping.model.ShoppingRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ShoppingRequestRepository extends JpaRepository<ShoppingRequest, Long> {
    List<ShoppingRequest> findAllByOrderByCreatedAtDesc();
}
