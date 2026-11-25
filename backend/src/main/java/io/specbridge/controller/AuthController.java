package io.specbridge.controller;

import io.specbridge.domain.entity.AppUser;
import io.specbridge.dto.AuthDtos;
import io.specbridge.repository.AppUserRepository;
import io.specbridge.security.JwtTokenService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody AuthDtos.RegisterRequest req) {
        if (userRepository.existsByEmail(req.getEmail())) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Користувач із таким email вже зареєстрований"));
        }
        AppUser user = userRepository.save(AppUser.builder()
                .email(req.getEmail().trim().toLowerCase())
                .fullName(req.getFullName().trim())
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .role(req.getRole())
                .createdAt(Instant.now())
                .build());

        String token = jwtTokenService.generateToken(user);
        return ResponseEntity.ok(new AuthDtos.AuthResponse(token, user.getId(), user.getEmail(), user.getFullName(), user.getRole()));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody AuthDtos.LoginRequest req) {
        AppUser user = userRepository.findByEmail(req.getEmail().trim().toLowerCase())
                .orElse(null);
        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Невірний email або пароль"));
        }
        String token = jwtTokenService.generateToken(user);
        return ResponseEntity.ok(new AuthDtos.AuthResponse(token, user.getId(), user.getEmail(), user.getFullName(), user.getRole()));
    }
}
