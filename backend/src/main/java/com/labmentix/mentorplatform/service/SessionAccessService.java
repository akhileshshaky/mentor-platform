
package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.entity.MentoringSession;
import com.labmentix.mentorplatform.enums.SessionStatus;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.SessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.ZoneId;
import java.time.LocalDateTime;

@Service
public class SessionAccessService {

    private final SessionRepository sessionRepository;

    public SessionAccessService(SessionRepository sessionRepository) {
        this.sessionRepository = sessionRepository;
    }

    private boolean expireIfNeeded(MentoringSession session) {
        if (session.isExpired()) {
            if (session.getStatus() == SessionStatus.SCHEDULED
                    || session.getStatus() == SessionStatus.IN_PROGRESS) {
                session.setStatus(SessionStatus.EXPIRED);
                sessionRepository.save(session);
            }
            return true;
        }

        return session.getStatus() == SessionStatus.EXPIRED;
    }

    @Transactional
    public boolean canAccessSession(Long sessionId, String email) {
        MentoringSession session = sessionRepository.findById(sessionId)
                .orElse(null);

        if (session == null || email == null || expireIfNeeded(session)) {
            return false;
        }

        return email.equals(session.getMentor().getEmail())
                || email.equals(session.getStudent().getEmail());
    }

    @Transactional
    public boolean canCollaborate(Long sessionId, String email) {
        MentoringSession session = sessionRepository.findById(sessionId)
                .orElse(null);

        if (session == null || email == null || expireIfNeeded(session)) {
            return false;
        }

        boolean isMember =
                email.equals(session.getMentor().getEmail())
                        || email.equals(session.getStudent().getEmail());

        if (!isMember || session.getStatus() != SessionStatus.IN_PROGRESS) {
            return false;
        }

        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));

        return !now.isBefore(session.getScheduledAt())
                && now.isBefore(session.getExpiresAt());
    }

    @Transactional(readOnly = true)
    public boolean isSessionMentor(Long sessionId, String email) {
        if (email == null) return false;

        MentoringSession session = sessionRepository.findById(sessionId)
                .orElse(null);

        return session != null
                && !session.isExpired()
                && session.getStatus() != SessionStatus.EXPIRED
                && email.equals(session.getMentor().getEmail())
                && session.getMentor().getRole() == UserRole.MENTOR;
    }

    @Transactional
    public boolean isSessionCompleted(Long sessionId) {
        MentoringSession session = sessionRepository.findById(sessionId)
                .orElse(null);

        return session != null
                && !expireIfNeeded(session)
                && session.getStatus() == SessionStatus.COMPLETED;
    }

    @Transactional
    public boolean canEditSession(Long sessionId, String email) {
        return canCollaborate(sessionId, email);
    }

    @Transactional
    public boolean canRequestCompletedEdit(Long sessionId, String email) {
        return isSessionMentor(sessionId, email)
                && isSessionCompleted(sessionId);
    }

    @Transactional
    public boolean canReadCollaboration(Long sessionId, String email) {
        if (!canAccessSession(sessionId, email)) {
            return false;
        }

        return canCollaborate(sessionId, email)
                || isSessionCompleted(sessionId);
    }
}
