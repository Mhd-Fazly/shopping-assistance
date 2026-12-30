package com.shopping.controller;

import com.shopping.model.ShoppingRequest;
import com.shopping.repository.ShoppingRequestRepository;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Random;

@RestController
@RequestMapping("/api/requests")
public class ShoppingRequestController {

    private final ShoppingRequestRepository repository;
    private final Random random = new Random();

    public ShoppingRequestController(ShoppingRequestRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "OK", "database", "MySQL");
    }

    @GetMapping
    public List<ShoppingRequest> getAll() {
        return repository.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping
    public ShoppingRequest create(@Valid @RequestBody ShoppingRequest request) {
        request.setStatus("PENDING");
        request.setShopperId(null);
        request.setShopperName(null);
        request.setShopperPhone(null);
        request.setReceiptImage(null);
        request.setActualBillAmount(null);
        request.setDeliveryOtp(null);
        request.setRiderNote(null);
        request.setCancelReason(null);
        request.setCheckedItems("{}");
        request.setDeliveryFee(0.0);
        return repository.save(request);
    }

    @PostMapping("/{id}/reorder")
    public ResponseEntity<?> reorder(@PathVariable Long id) {
        return repository.findById(id)
                .map(old -> {
                    ShoppingRequest copy = new ShoppingRequest();
                    copy.setCustomerId(old.getCustomerId());
                    copy.setCustomerName(old.getCustomerName());
                    copy.setItemName(old.getItemName());
                    copy.setQuantity(old.getQuantity());
                    copy.setBudget(old.getBudget());
                    copy.setPreferredStore(old.getPreferredStore());
                    copy.setDeliveryAddress(old.getDeliveryAddress());
                    copy.setPhoneNumber(old.getPhoneNumber());
                    copy.setPaymentMethod(old.getPaymentMethod());
                    copy.setNotes(old.getNotes());
                    copy.setScheduledTime("Deliver Now");
                    copy.setStatus("PENDING");
                    copy.setDeliveryFee(0.0);
                    copy.setCheckedItems("{}");
                    return ResponseEntity.ok(repository.save(copy));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateRequest(
            @PathVariable Long id,
            @Valid @RequestBody ShoppingRequest updated) {
        return repository.findById(id)
                .map(existing -> {
                    if (!"PENDING".equals(existing.getStatus())) {
                        return ResponseEntity.badRequest()
                                .body(Map.of("error", "Only PENDING requests can be edited."));
                    }
                    existing.setItemName(updated.getItemName());
                    existing.setQuantity(updated.getQuantity());
                    existing.setBudget(updated.getBudget());
                    existing.setPreferredStore(updated.getPreferredStore());
                    existing.setDeliveryAddress(updated.getDeliveryAddress());
                    existing.setPhoneNumber(updated.getPhoneNumber());
                    existing.setPaymentMethod(updated.getPaymentMethod());
                    existing.setScheduledTime(updated.getScheduledTime());
                    existing.setNotes(updated.getNotes());
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/accept")
    public ResponseEntity<?> acceptOrder(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        return repository.findById(id)
                .map(existing -> {
                    if (!"PENDING".equals(existing.getStatus())) {
                        return ResponseEntity.badRequest()
                                .body(Map.of("error", "This request is already taken."));
                    }
                    Object shopperIdObj = body.get("shopperId");
                    Long shopperId = shopperIdObj != null ? Long.valueOf(shopperIdObj.toString()) : null;
                    String shopperName = body.getOrDefault("shopperName", "Shopper").toString();
                    Object shopperPhoneObj = body.get("shopperPhone");
                    String shopperPhone = shopperPhoneObj != null ? shopperPhoneObj.toString().trim() : "";

                    existing.setShopperId(shopperId);
                    existing.setShopperName(shopperName);
                    existing.setShopperPhone(shopperPhone);

                    if (body.get("deliveryFee") != null) {
                        double fee = Double.parseDouble(body.get("deliveryFee").toString());
                        if (fee >= 0) existing.setDeliveryFee(fee);
                    }

                    String otp = String.format("%04d", 1000 + random.nextInt(9000));
                    existing.setDeliveryOtp(otp);
                    existing.setRiderNote("Accepted your order");
                    existing.setStatus("ACCEPTED");
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/delivery-fee")
    public ResponseEntity<?> updateDeliveryFee(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        Object feeObj = body.get("deliveryFee");
        if (feeObj == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "deliveryFee is required."));
        }
        double fee = Double.parseDouble(feeObj.toString());
        if (fee < 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "Delivery fee cannot be negative."));
        }
        return repository.findById(id)
                .map(existing -> {
                    existing.setDeliveryFee(fee);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/bill")
    public ResponseEntity<?> updateActualBill(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        Object amountObj = body.get("actualBillAmount");
        if (amountObj == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "actualBillAmount is required."));
        }
        double amount = Double.parseDouble(amountObj.toString());
        if (amount < 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "Bill amount cannot be negative."));
        }
        return repository.findById(id)
                .map(existing -> {
                    existing.setActualBillAmount(amount);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/receipt")
    public ResponseEntity<?> uploadReceipt(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String receiptImage = body.get("receiptImage");
        if (receiptImage == null || receiptImage.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "receiptImage is required."));
        }
        return repository.findById(id)
                .map(existing -> {
                    existing.setReceiptImage(receiptImage);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/items-progress")
    public ResponseEntity<?> updateItemsProgress(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String checkedItems = body.getOrDefault("checkedItems", "{}");
        return repository.findById(id)
                .map(existing -> {
                    existing.setCheckedItems(checkedItems);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/note")
    public ResponseEntity<?> updateRiderNote(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String note = body.getOrDefault("riderNote", "").trim();
        return repository.findById(id)
                .map(existing -> {
                    existing.setRiderNote(note);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ShoppingRequest> updateStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String newStatus = body.getOrDefault("status", "PENDING").toUpperCase();
        return repository.findById(id)
                .map(existing -> {
                    existing.setStatus(newStatus);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/deliver")
    public ResponseEntity<?> markDelivered(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String otp = body.getOrDefault("otp", "").trim();
        return repository.findById(id)
                .map(existing -> {
                    if (existing.getDeliveryOtp() != null
                            && !existing.getDeliveryOtp().isBlank()
                            && !existing.getDeliveryOtp().equals(otp)) {
                        return ResponseEntity.badRequest()
                                .body(Map.of("error", "Incorrect 4-digit delivery PIN."));
                    }
                    existing.setStatus("DELIVERED");
                    existing.setRiderNote("Order delivered");
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/cancel")
    public ResponseEntity<?> cancelOrder(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String reason = body.getOrDefault("reason", "Cancelled by user").trim();
        return repository.findById(id)
                .map(existing -> {
                    if ("DELIVERED".equals(existing.getStatus())) {
                        return ResponseEntity.badRequest()
                                .body(Map.of("error", "Delivered orders cannot be cancelled."));
                    }
                    existing.setStatus("CANCELLED");
                    existing.setCancelReason(reason);
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/rate")
    public ResponseEntity<?> rateOrder(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        String target = String.valueOf(body.getOrDefault("target", "RIDER")).toUpperCase();
        int stars = Integer.parseInt(String.valueOf(body.getOrDefault("rating", "5")));
        if (stars < 1 || stars > 5) {
            return ResponseEntity.badRequest().body(Map.of("error", "Rating must be between 1 and 5."));
        }
        return repository.findById(id)
                .map(existing -> {
                    if ("CUSTOMER".equals(target)) {
                        existing.setCustomerRating(stars);
                    } else {
                        existing.setRiderRating(stars);
                    }
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        if (!repository.existsById(id)) return ResponseEntity.notFound().build();
        repository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}