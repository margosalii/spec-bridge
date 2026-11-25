package io.specbridge.config;

import io.specbridge.domain.entity.AppUser;
import io.specbridge.domain.enums.UserRole;
import io.specbridge.repository.AppUserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
@RequiredArgsConstructor
public class InitialUsersSetup implements CommandLineRunner {

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        if (!userRepository.existsByEmail("customer@specbridge.io")) {
            userRepository.save(AppUser.builder()
                    .email("customer@specbridge.io")
                    .fullName("Олена Коваленко")
                    .passwordHash(passwordEncoder.encode("customer123"))
                    .role(UserRole.CUSTOMER)
                    .createdAt(Instant.now())
                    .build());
        }
        if (!userRepository.existsByEmail("developer@specbridge.io")) {
            userRepository.save(AppUser.builder()
                    .email("developer@specbridge.io")
                    .fullName("Андрій Мельник")
                    .passwordHash(passwordEncoder.encode("developer123"))
                    .role(UserRole.DEVELOPER)
                    .createdAt(Instant.now())
                    .build());
        }
    }
}
