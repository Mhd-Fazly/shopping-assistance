package com.shopping.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

@Entity
@Table(name = "shopping_requests")
public class ShoppingRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long customerId;
    private String customerName;

    private Long shopperId;
    private String shopperName;
    private String shopperPhone;

    @NotBlank(message = "Item name is required")
    @Column(columnDefinition = "TEXT")
    private String itemName;

    private Integer quantity = 1;

    @NotNull(message = "Budget is required")
    private Double budget;

    private Double actualBillAmount;
    private Double deliveryFee = 0.0;

    private String preferredStore;
    private String deliveryAddress;
    private String phoneNumber;
    private String paymentMethod = "COD";
    private String scheduledTime = "Deliver Now";
    private String deliveryOtp;
    private String riderNote;
    private String cancelReason;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(columnDefinition = "TEXT")
    private String checkedItems;

    @Column(columnDefinition = "LONGTEXT")
    private String receiptImage;

    private Integer riderRating;
    private Integer customerRating;

    private String status = "PENDING";
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) this.createdAt = LocalDateTime.now();
        if (this.status == null) this.status = "PENDING";
        if (this.deliveryFee == null) this.deliveryFee = 0.0;
        if (this.quantity == null) this.quantity = 1;
        if (this.paymentMethod == null) this.paymentMethod = "COD";
        if (this.scheduledTime == null || this.scheduledTime.isBlank()) this.scheduledTime = "Deliver Now";
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getCustomerId() { return customerId; }
    public void setCustomerId(Long customerId) { this.customerId = customerId; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public Long getShopperId() { return shopperId; }
    public void setShopperId(Long shopperId) { this.shopperId = shopperId; }

    public String getShopperName() { return shopperName; }
    public void setShopperName(String shopperName) { this.shopperName = shopperName; }

    public String getShopperPhone() { return shopperPhone; }
    public void setShopperPhone(String shopperPhone) { this.shopperPhone = shopperPhone; }

    public String getItemName() { return itemName; }
    public void setItemName(String itemName) { this.itemName = itemName; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public Double getBudget() { return budget; }
    public void setBudget(Double budget) { this.budget = budget; }

    public Double getActualBillAmount() { return actualBillAmount; }
    public void setActualBillAmount(Double actualBillAmount) { this.actualBillAmount = actualBillAmount; }

    public Double getDeliveryFee() { return deliveryFee; }
    public void setDeliveryFee(Double deliveryFee) { this.deliveryFee = deliveryFee; }

    public String getPreferredStore() { return preferredStore; }
    public void setPreferredStore(String preferredStore) { this.preferredStore = preferredStore; }

    public String getDeliveryAddress() { return deliveryAddress; }
    public void setDeliveryAddress(String deliveryAddress) { this.deliveryAddress = deliveryAddress; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getScheduledTime() { return scheduledTime; }
    public void setScheduledTime(String scheduledTime) { this.scheduledTime = scheduledTime; }

    public String getDeliveryOtp() { return deliveryOtp; }
    public void setDeliveryOtp(String deliveryOtp) { this.deliveryOtp = deliveryOtp; }

    public String getRiderNote() { return riderNote; }
    public void setRiderNote(String riderNote) { this.riderNote = riderNote; }

    public String getCancelReason() { return cancelReason; }
    public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getCheckedItems() { return checkedItems; }
    public void setCheckedItems(String checkedItems) { this.checkedItems = checkedItems; }

    public String getReceiptImage() { return receiptImage; }
    public void setReceiptImage(String receiptImage) { this.receiptImage = receiptImage; }

    public Integer getRiderRating() { return riderRating; }
    public void setRiderRating(Integer riderRating) { this.riderRating = riderRating; }

    public Integer getCustomerRating() { return customerRating; }
    public void setCustomerRating(Integer customerRating) { this.customerRating = customerRating; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}