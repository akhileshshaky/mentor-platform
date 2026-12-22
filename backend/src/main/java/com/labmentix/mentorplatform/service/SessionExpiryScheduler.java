
package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.entity.MentoringSession;
import com.labmentix.mentorplatform.enums.SessionStatus;
import com.labmentix.mentorplatform.repository.SessionRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.time.ZoneId;

@Component
public class SessionExpiryScheduler {

    private final SessionRepository sessionRepository;

    public SessionExpiryScheduler(SessionRepository sessionRepository) {
        this.sessionRepository = sessionRepository;
    }

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void expireSessions() {
        LocalDateTime cutoff =
                LocalDateTime.now(ZoneId.of("Asia/Kolkata")).minusHours(24);

        List<MentoringSession> expiredSessions =
                sessionRepository.findByStatusInAndScheduledAtLessThanEqual(
                        List.of(
                                SessionStatus.SCHEDULED,
                                SessionStatus.IN_PROGRESS
                        ),
                        cutoff
                );

        for (MentoringSession session : expiredSessions) {
            session.setStatus(SessionStatus.EXPIRED);
        }

        if (!expiredSessions.isEmpty()) {
            sessionRepository.saveAll(expiredSessions);
        }
    }
}
