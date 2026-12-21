
package com.labmentix.mentorplatform.dto;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDateTime;

public class CreateSessionRequest {

    @NotNull(message = "Student ID is required")
    private Long studentId;

    @NotNull(message = "Session date and time is required")
    @Future(message = "Session time must be in the future")
    private LocalDateTime scheduledAt;

    @NotNull(message = "Session duration is required")
    @Positive(message = "Duration must be greater than zero")
    private Integer durationMinutes;

    public Long getStudentId() {
        return studentId;
    }

    public void setStudentId(Long studentId) {
        this.studentId = studentId;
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
}
