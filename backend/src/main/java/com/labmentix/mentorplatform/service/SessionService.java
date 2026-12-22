
package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.dto.CreateSessionRequest;
import com.labmentix.mentorplatform.dto.SessionResponse;
import com.labmentix.mentorplatform.dto.UpdateSessionScheduleRequest;
import com.labmentix.mentorplatform.entity.MentoringSession;
import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.SessionStatus;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.SessionRepository;
import com.labmentix.mentorplatform.repository.UserRepository;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

@Service
public class SessionService {

    private final SessionRepository sessionRepository;
    private final UserRepository userRepository;

    private static final ZoneId APP_ZONE =
            ZoneId.of("Asia/Kolkata");

    public SessionService(
            SessionRepository sessionRepository,
            UserRepository userRepository) {

        this.sessionRepository = sessionRepository;
        this.userRepository = userRepository;
    }

    // =========================================================
    // SESSION EXPIRY VALIDATION
    // =========================================================

    private void ensureSessionNotExpired(MentoringSession session) {

        if (session.isExpired()
                || session.getStatus() == SessionStatus.EXPIRED) {

            throw new IllegalStateException(
                    "Session has expired. Access is no longer available."
            );
        }
    }

    // =========================================================
    // CREATE SESSION
    // =========================================================

    @Transactional
    public SessionResponse createSession(
            CreateSessionRequest request,
            String mentorEmail) {

        User mentor = userRepository.findByEmail(mentorEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Mentor not found"));

        Long mentorId = mentor.getId();
        Long studentId = request.getStudentId();

        if (mentorId.equals(studentId)) {
            throw new IllegalArgumentException(
                    "Mentor cannot schedule a session with themselves");
        }

        // Acquire locks in ascending ID order
        Long firstId = mentorId.compareTo(studentId) < 0
                ? mentorId : studentId;

        Long secondId = mentorId.compareTo(studentId) < 0
                ? studentId : mentorId;

        User firstUser = userRepository.findByIdForUpdate(firstId)
                .orElseThrow(() -> new IllegalArgumentException(
                        firstId.equals(mentorId)
                                ? "Mentor not found"
                                : "Student not found"));

        User secondUser = userRepository.findByIdForUpdate(secondId)
                .orElseThrow(() -> new IllegalArgumentException(
                        secondId.equals(mentorId)
                                ? "Mentor not found"
                                : "Student not found"));

        mentor = mentorId.equals(firstId) ? firstUser : secondUser;

        User student = studentId.equals(firstId) ? firstUser : secondUser;

        if (mentor.getRole() != UserRole.MENTOR) {
            throw new IllegalArgumentException(
                    "Only mentors can schedule sessions");
        }

        if (student.getRole() != UserRole.STUDENT) {
            throw new IllegalArgumentException(
                    "Selected user is not a student");
        }

        // Validate duration
        Integer duration = request.getDurationMinutes();

        if (duration == null || duration < 15) {
            throw new IllegalArgumentException(
                    "Session duration must be at least 15 minutes");
        }

        // Validate scheduled time using IST
        LocalDateTime newStart = request.getScheduledAt();

        if (newStart == null || !newStart.isAfter(LocalDateTime.now(APP_ZONE))) {
            throw new IllegalArgumentException(
                    "Session must be scheduled for a future date and time");
        }

        LocalDateTime newEnd = newStart.plusMinutes(duration);

        List<String> activeStatuses = List.of(
                SessionStatus.SCHEDULED.name(),
                SessionStatus.IN_PROGRESS.name()
        );

        // Check mentor availability
        boolean mentorConflict =
                sessionRepository.hasMentorOverlappingSession(
                        mentor.getId(),
                        newStart,
                        newEnd,
                        activeStatuses
                );

        if (mentorConflict) {
            throw new IllegalArgumentException(
                    "You already have another session scheduled during this time");
        }

        // Check student availability
        boolean studentConflict =
                sessionRepository.hasStudentOverlappingSession(
                        student.getId(),
                        newStart,
                        newEnd,
                        activeStatuses
                );

        if (studentConflict) {
            throw new IllegalArgumentException(
                    "Student already has another session scheduled during this time");
        }

        // Create session
        MentoringSession session = new MentoringSession();

        session.setMentor(mentor);
        session.setStudent(student);
        session.setScheduledAt(newStart);
        session.setDurationMinutes(duration);

        MentoringSession savedSession =
                sessionRepository.save(session);

        return mapToResponse(savedSession);
    }

    // =========================================================
    // MAP SESSION RESPONSE
    // =========================================================

    private SessionResponse mapToResponse(
            MentoringSession session) {

        SessionResponse response = new SessionResponse();

        response.setId(session.getId());
        response.setSessionCode(session.getSessionCode());
        response.setMentorName(session.getMentor().getName());
        response.setStudentName(session.getStudent().getName());
        response.setScheduledAt(session.getScheduledAt());
        response.setDurationMinutes(session.getDurationMinutes());
        response.setStatus(session.getStatus());

        return response;
    }

    // =========================================================
    // UPDATE SESSION SCHEDULE
    // =========================================================

    @Transactional
    public SessionResponse updateSessionSchedule(
            Long sessionId,
            UpdateSessionScheduleRequest request,
            String mentorEmail) {

        User mentor = userRepository.findByEmail(mentorEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Mentor not found"));

        if (mentor.getRole() != UserRole.MENTOR) {
            throw new IllegalArgumentException(
                    "Only mentors can update session schedules");
        }

        MentoringSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        if (!session.getMentor().getId().equals(mentor.getId())) {
            throw new AccessDeniedException(
                    "You are not authorized to update this session");
        }

        ensureSessionNotExpired(session);

        if (session.getStatus() != SessionStatus.SCHEDULED) {
            throw new IllegalStateException(
                    "Only scheduled sessions can be rescheduled");
        }

        LocalDateTime newStart = request.getScheduledAt();
        Integer duration = request.getDurationMinutes();

        if (newStart == null || !newStart.isAfter(LocalDateTime.now(APP_ZONE))) {
            throw new IllegalArgumentException(
                    "Session must be scheduled for a future time");
        }

        if (duration == null || duration < 15) {
            throw new IllegalArgumentException(
                    "Session duration must be at least 15 minutes");
        }

        LocalDateTime newEnd = newStart.plusMinutes(duration);

        List<String> activeStatuses = List.of(
                SessionStatus.SCHEDULED.name(),
                SessionStatus.IN_PROGRESS.name()
        );

        boolean mentorConflict =
                sessionRepository.hasMentorOverlappingSessionExcluding(
                        mentor.getId(),
                        sessionId,
                        newStart,
                        newEnd,
                        activeStatuses
                );

        if (mentorConflict) {
            throw new IllegalArgumentException(
                    "You already have another session during this time");
        }

        boolean studentConflict =
                sessionRepository.hasStudentOverlappingSessionExcluding(
                        session.getStudent().getId(),
                        sessionId,
                        newStart,
                        newEnd,
                        activeStatuses
                );

        if (studentConflict) {
            throw new IllegalArgumentException(
                    "Student already has another session during this time");
        }

        session.setScheduledAt(newStart);
        session.setDurationMinutes(duration);

        return mapToResponse(sessionRepository.save(session));
    }

    // =========================================================
    // START SESSION
    // =========================================================

    @Transactional
    public SessionResponse startSession(
            String sessionCode,
            String mentorEmail) {

        User mentor = userRepository.findByEmail(mentorEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Mentor not found"));

        if (mentor.getRole() != UserRole.MENTOR) {
            throw new IllegalArgumentException(
                    "Only mentors can start sessions");
        }

        MentoringSession session = sessionRepository
                .findBySessionCode(sessionCode)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        if (!session.getMentor().getId().equals(mentor.getId())) {
            throw new AccessDeniedException(
                    "You are not authorized to start this session");
        }

        ensureSessionNotExpired(session);

        if (session.getStatus() != SessionStatus.SCHEDULED) {
            throw new IllegalArgumentException(
                    "Only scheduled sessions can be started");
        }

        LocalDateTime now = LocalDateTime.now(APP_ZONE);

        LocalDateTime allowedStartTime =
                session.getScheduledAt().minusMinutes(5);

        LocalDateTime allowedEndTime =
                session.getScheduledAt().plusMinutes(5);

        if (now.isBefore(allowedStartTime)
                || now.isAfter(allowedEndTime)) {

            throw new IllegalArgumentException(
                    "Session can only be started within 5 minutes before or after the scheduled time"
            );
        }

        session.setStatus(SessionStatus.IN_PROGRESS);

        MentoringSession updatedSession =
                sessionRepository.save(session);

        return mapToResponse(updatedSession);
    }

    // =========================================================
    // END SESSION
    // =========================================================

    @Transactional
    public SessionResponse endSession(
            String sessionCode,
            String mentorEmail) {

        User mentor = userRepository.findByEmail(mentorEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Mentor not found"));

        if (mentor.getRole() != UserRole.MENTOR) {
            throw new IllegalArgumentException(
                    "Only mentors can end sessions");
        }

        MentoringSession session = sessionRepository
                .findBySessionCode(sessionCode)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        if (!session.getMentor().getId().equals(mentor.getId())) {
            throw new AccessDeniedException(
                    "You are not authorized to end this session");
        }

        ensureSessionNotExpired(session);

        if (session.getStatus() != SessionStatus.IN_PROGRESS) {
            throw new IllegalArgumentException(
                    "Only ongoing sessions can be ended");
        }

        session.setStatus(SessionStatus.COMPLETED);

        MentoringSession updatedSession =
                sessionRepository.save(session);

        return mapToResponse(updatedSession);
    }

    // =========================================================
    // DELETE SESSION
    // =========================================================

    @Transactional
    public void deleteSession(
            String sessionCode,
            String mentorEmail) {

        User mentor = userRepository.findByEmail(mentorEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Mentor not found"));

        if (mentor.getRole() != UserRole.MENTOR) {
            throw new IllegalArgumentException(
                    "Only mentors can delete sessions");
        }

        MentoringSession session = sessionRepository
                .findBySessionCode(sessionCode)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        if (!session.getMentor().getId().equals(mentor.getId())) {
            throw new AccessDeniedException(
                    "You are not authorized to delete this session");
        }

        ensureSessionNotExpired(session);

        if (session.getStatus() != SessionStatus.SCHEDULED) {
            throw new IllegalArgumentException(
                    "Only scheduled sessions can be deleted");
        }

        sessionRepository.delete(session);
    }

    // =========================================================
    // JOIN SESSION
    // =========================================================

    @Transactional
    public SessionResponse joinSession(
            String sessionCode,
            String studentEmail) {

        User student = userRepository.findByEmail(studentEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("Student not found"));

        if (student.getRole() != UserRole.STUDENT) {
            throw new IllegalArgumentException(
                    "Only students can join sessions");
        }

        MentoringSession session = sessionRepository
                .findBySessionCode(sessionCode)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        if (!session.getStudent().getId().equals(student.getId())) {
            throw new AccessDeniedException(
                    "You are not authorized to join this session");
        }

        ensureSessionNotExpired(session);

        if (session.getStatus() != SessionStatus.IN_PROGRESS) {
            throw new IllegalArgumentException(
                    "Session is not in progress");
        }

        LocalDateTime now = LocalDateTime.now(APP_ZONE);

        if (now.isBefore(session.getScheduledAt())) {
            throw new IllegalArgumentException(
                    "Session has not started yet");
        }

        // Session duration no longer controls the 24-hour access limit.
        // Expiry is calculated from scheduledAt + 24 hours.

        return mapToResponse(session);
    }

    // =========================================================
    // GET MY SESSIONS
    // =========================================================

    @Transactional(readOnly = true)
    public List<SessionResponse> getMySessions(String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found"));

        List<MentoringSession> sessions;

        if (user.getRole() == UserRole.MENTOR) {

            sessions = sessionRepository
                    .findByMentor_IdOrderByScheduledAtDesc(user.getId());

        } else if (user.getRole() == UserRole.STUDENT) {

            sessions = sessionRepository
                    .findByStudent_IdOrderByScheduledAtDesc(user.getId());

        } else {
            throw new IllegalArgumentException("Invalid user role");
        }

        return sessions.stream()
                .map(this::mapToResponse)
                .toList();
    }

    // =========================================================
    // GET SESSION BY ID
    // =========================================================

    @Transactional
    public SessionResponse getSessionById(
            Long sessionId,
            String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found"));

        MentoringSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        boolean isMentor =
                session.getMentor().getId().equals(user.getId());

        boolean isStudent =
                session.getStudent().getId().equals(user.getId());

        if (!isMentor && !isStudent) {
            throw new AccessDeniedException(
                    "You are not authorized to access this session");
        }

        if (session.isExpired()
                && (session.getStatus() == SessionStatus.SCHEDULED
                || session.getStatus() == SessionStatus.IN_PROGRESS)) {

            session.setStatus(SessionStatus.EXPIRED);
            sessionRepository.save(session);
        }

        return mapToResponse(session);
    }
}
