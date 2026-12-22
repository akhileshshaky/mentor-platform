
package com.labmentix.mentorplatform.entity;

import com.labmentix.mentorplatform.enums.SessionStatus;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;
import java.time.LocalDateTime;
import java.time.ZoneId;

@Entity
@Table(name = "mentoring_sessions")
public class MentoringSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mentor_id", nullable = false)
    private User mentor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Column(nullable = false, unique = true)
    private String sessionCode;

    @Column(nullable = false)
    private LocalDateTime scheduledAt;

    @Column(nullable = false)
    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SessionStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        this.sessionCode = UUID.randomUUID().toString();
        this.status = SessionStatus.SCHEDULED;
        this.createdAt = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
    }

    public LocalDateTime getExpiresAt() {
        return scheduledAt.plusHours(24);
    }

    public boolean isExpired() {
        return !LocalDateTime.now(ZoneId.of("Asia/Kolkata")).isBefore(getExpiresAt());
    }

    public Long getId() {
        return id;
    }

    public User getMentor() {
        return mentor;
    }

    public void setMentor(User mentor) {
        this.mentor = mentor;
    }

    public User getStudent() {
        return student;
    }

    public void setStudent(User student) {
        this.student = student;
    }

    public String getSessionCode() {
        return sessionCode;
    }

    public LocalDateTime getScheduledAt() {
        return scheduledAt;
    }

    public void setScheduledAt(LocalDateTime scheduledAt) {
        this.scheduledAt = scheduledAt;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public SessionStatus getStatus() {
        return status;
    }

    public void setStatus(SessionStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
