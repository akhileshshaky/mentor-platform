package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.dto.AdminUserResponse;
import com.labmentix.mentorplatform.dto.AdminUserUpdateRequest;
import com.labmentix.mentorplatform.dto.AuthResponse;
import com.labmentix.mentorplatform.dto.LoginRequest;
import com.labmentix.mentorplatform.dto.RegisterRequest;
import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.UserRepository;
import com.labmentix.mentorplatform.Security.jwt.JwtService;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtService jwtService) {

        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
    }

    // Public registration: STUDENT only
    public String register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email already registered");
        }

        User user = new User();
        user.setName(request.getName());
        user.setEmail(request.getEmail());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(UserRole.STUDENT);

        userRepository.save(user);
        return "Registration successful";
    }

    // ADMIN-only workflow: create MENTOR
    public String createMentor(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email already registered");
        }

        User mentor = new User();
        mentor.setName(request.getName());
        mentor.setEmail(request.getEmail());
        mentor.setPassword(passwordEncoder.encode(request.getPassword()));
        mentor.setRole(UserRole.MENTOR);

        userRepository.save(mentor);
        return "Mentor account created successfully";
    }

    // Login
    public AuthResponse login(LoginRequest request) {

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getEmail(),
                        request.getPassword()
                )
        );

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found")
                );

        String token = jwtService.generateToken(user.getEmail());

        return new AuthResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                token
        );
    }

    // Admin dashboard statistics
    public long countMentors() {
        return userRepository.countByRole(UserRole.MENTOR);
    }

    public long countStudents() {
        return userRepository.countByRole(UserRole.STUDENT);
    }

    // List users without exposing password
    public List<AdminUserResponse> getUsersByRole(UserRole role) {

        if (role != UserRole.MENTOR && role != UserRole.STUDENT) {
            throw new IllegalArgumentException("Invalid user role");
        }

        return userRepository.findByRole(role)
                .stream()
                .map(this::toAdminUserResponse)
                .toList();
    }

    // Update mentor or student
    @Transactional
    public AdminUserResponse updateUser(
            Long id,
            UserRole expectedRole,
            AdminUserUpdateRequest request) {

        User user = userRepository.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found")
                );

        if (user.getRole() != expectedRole) {
            throw new IllegalArgumentException("User role mismatch");
        }

        if (userRepository.existsByEmailAndIdNot(request.getEmail(), id)) {
            throw new IllegalArgumentException("Email already registered");
        }

        user.setName(request.getName());
        user.setEmail(request.getEmail());

        return toAdminUserResponse(userRepository.save(user));
    }

    // Delete mentor or student; never delete ADMIN through this workflow
    @Transactional
    public void deleteUser(Long id, UserRole expectedRole) {

        User user = userRepository.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found")
                );

        if (user.getRole() != expectedRole) {
            throw new IllegalArgumentException("User role mismatch");
        }

        userRepository.delete(user);
        userRepository.flush();
    }

    private AdminUserResponse toAdminUserResponse(User user) {
        return new AdminUserResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getCreatedAt()
        );
    }
}