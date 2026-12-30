package com.shopping.controller;

import com.shopping.model.User;
import com.shopping.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;

    public AuthController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
        String fullName = body.getOrDefault("fullName", "").trim();
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String password = body.getOrDefault("password", "");
        String role = body.getOrDefault("role", "CUSTOMER").toUpperCase();

        if (fullName.isBlank() || email.isBlank() || password.length() < 6) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Valid name, email, and 6+ char password are required."));
        }
        if (userRepository.findByEmail(email).isPresent()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "An account with this email already exists."));
        }

        User user = new User();
        user.setFullName(fullName);
        user.setEmail(email);
        user.setPassword(password);
        user.setRole("SHOPPER".equals(role) ? "SHOPPER" : "CUSTOMER");
        return ResponseEntity.ok(userRepository.save(user));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String password = body.getOrDefault("password", "");

        Optional<User> opt = userRepository.findByEmail(email);
        if (opt.isEmpty() || !opt.get().getPassword().equals(password)) {
            return ResponseEntity.status(401)
                    .body(Map.of("error", "Invalid email or password."));
        }
        return ResponseEntity.ok(opt.get());
    }

    @PostMapping("/google")
    public ResponseEntity<?> googleLogin(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String fullName = body.getOrDefault("fullName", "Google User").trim();
        String role = body.getOrDefault("role", "CUSTOMER").toUpperCase();

        if (email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Google email is required."));
        }
        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            return ResponseEntity.ok(existing.get());
        }
        User user = new User();
        user.setFullName(fullName);
        user.setEmail(email);
        user.setPassword("GOOGLE_" + UUID.randomUUID());
        user.setRole("SHOPPER".equals(role) ? "SHOPPER" : "CUSTOMER");
        return ResponseEntity.ok(userRepository.save(user));
    }

    @PutMapping("/{id}/profile")
    public ResponseEntity<?> updateProfile(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return userRepository.findById(id)
                .map(user -> {
                    if (body.containsKey("fullName") && !body.get("fullName").isBlank()) {
                        user.setFullName(body.get("fullName").trim());
                    }
                    if (body.containsKey("phone")) user.setPhone(body.get("phone").trim());
                    if (body.containsKey("address")) user.setAddress(body.get("address").trim());
                    if (body.containsKey("addressLabel")) user.setAddressLabel(body.get("addressLabel").trim());
                    if (body.containsKey("deliveryNotes")) user.setDeliveryNotes(body.get("deliveryNotes").trim());
                    if (body.containsKey("preferredPayment")) user.setPreferredPayment(body.get("preferredPayment").trim());
                    if (body.containsKey("vehicleType")) user.setVehicleType(body.get("vehicleType").trim());
                    if (body.containsKey("vehiclePlate")) user.setVehiclePlate(body.get("vehiclePlate").trim());
                    if (body.containsKey("serviceArea")) user.setServiceArea(body.get("serviceArea").trim());
                    return ResponseEntity.ok(userRepository.save(user));
                })
                .orElse(ResponseEntity.notFound().build());
    }
}