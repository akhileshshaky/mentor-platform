package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.AdminUserResponse;
import com.labmentix.mentorplatform.dto.AdminUserUpdateRequest;
import com.labmentix.mentorplatform.dto.RegisterRequest;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.service.AuthService;

import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminMentorController {

    private final AuthService authService;

    public AdminMentorController(AuthService authService) {
        this.authService = authService;
    }

    @GetMapping("/dashboard/stats")
    public ResponseEntity<Map<String, Long>> getDashboardStats() {

        long mentors = authService.countMentors();
        long students = authService.countStudents();

        return ResponseEntity.ok(Map.of(
                "totalMentors", mentors,
                "totalStudents", students,
                "totalUsers", mentors + students
        ));
    }

    @PostMapping("/mentors")
    public ResponseEntity<String> createMentor(
            @Valid @RequestBody RegisterRequest request) {

        String response = authService.createMentor(request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/mentors")
    public ResponseEntity<List<AdminUserResponse>> getMentors() {
        return ResponseEntity.ok(
                authService.getUsersByRole(UserRole.MENTOR)
        );
    }

    @PutMapping("/mentors/{id}")
    public ResponseEntity<?> updateMentor(
            @PathVariable Long id,
            @Valid @RequestBody AdminUserUpdateRequest request) {

        try {
            return ResponseEntity.ok(
                    authService.updateUser(id, UserRole.MENTOR, request)
            );
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(ex.getMessage());
        }
    }

    @DeleteMapping("/mentors/{id}")
    public ResponseEntity<?> deleteMentor(@PathVariable Long id) {
        return deleteAccount(id, UserRole.MENTOR);
    }

    @GetMapping("/students")
    public ResponseEntity<List<AdminUserResponse>> getStudents() {
        return ResponseEntity.ok(
                authService.getUsersByRole(UserRole.STUDENT)
        );
    }

    @PutMapping("/students/{id}")
    public ResponseEntity<?> updateStudent(
            @PathVariable Long id,
            @Valid @RequestBody AdminUserUpdateRequest request) {

        try {
            return ResponseEntity.ok(
                    authService.updateUser(id, UserRole.STUDENT, request)
            );
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(ex.getMessage());
        }
    }

    @DeleteMapping("/students/{id}")
    public ResponseEntity<?> deleteStudent(@PathVariable Long id) {
        return deleteAccount(id, UserRole.STUDENT);
    }

    private ResponseEntity<?> deleteAccount(Long id, UserRole role) {
        try {
            authService.deleteUser(id, role);
            return ResponseEntity.ok("Account deleted successfully");
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(ex.getMessage());
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body("This account has linked records and cannot be deleted. Existing platform data has been preserved.");
        }
    }
}