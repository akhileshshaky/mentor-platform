
package com.labmentix.mentorplatform.config;

import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrap implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin-bootstrap.enabled:false}")
    private boolean enabled;

    @Value("${app.admin-bootstrap.name:}")
    private String name;

    @Value("${app.admin-bootstrap.email:}")
    private String email;

    @Value("${app.admin-bootstrap.password:}")
    private String password;

    public AdminBootstrap(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {

        if (!enabled) {
            return;
        }

        if (name.isBlank() || email.isBlank() || password.isBlank()) {
            throw new IllegalStateException(
                    "Admin bootstrap is enabled but credentials are incomplete."
            );
        }

        if (password.length() < 12) {
            throw new IllegalStateException(
                    "Admin bootstrap password must contain at least 12 characters."
            );
        }

        var existingUser = userRepository.findByEmail(email);

        if (existingUser.isPresent()) {
            if (existingUser.get().getRole() != UserRole.ADMIN) {
                throw new IllegalStateException(
                        "Bootstrap email already belongs to a non-admin user. "
                                + "No role changes were made."
                );
            }

            return;
        }

        User admin = new User();
        admin.setName(name);
        admin.setEmail(email);
        admin.setPassword(passwordEncoder.encode(password));
        admin.setRole(UserRole.ADMIN);

        userRepository.save(admin);

        System.out.println("Initial ADMIN account created successfully.");
    }
}
