
package com.labmentix.mentorplatform.repository;

import com.labmentix.mentorplatform.entity.MentoringSession;
import com.labmentix.mentorplatform.enums.SessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SessionRepository extends JpaRepository<MentoringSession, Long> {

    Optional<MentoringSession> findBySessionCode(String sessionCode);

    List<MentoringSession> findByMentor_IdOrderByScheduledAtDesc(Long mentorId);

    List<MentoringSession> findByStudent_IdOrderByScheduledAtDesc(Long studentId);

    boolean existsBySessionCode(String sessionCode);

    @Query(value = """
    SELECT EXISTS (
        SELECT 1
        FROM mentoring_sessions s
        WHERE s.mentor_id = :mentorId
        AND s.status IN (:statuses)
        AND s.scheduled_at < :newEnd
        AND s.scheduled_at +
            (s.duration_minutes * INTERVAL '1 minute') > :newStart
    )
    """, nativeQuery = true)
    boolean hasMentorOverlappingSession(
            @Param("mentorId") Long mentorId,
            @Param("newStart") LocalDateTime newStart,
            @Param("newEnd") LocalDateTime newEnd,
            @Param("statuses") List<String> statuses
    );

    @Query(value = """
    SELECT EXISTS (
        SELECT 1
        FROM mentoring_sessions s
        WHERE s.student_id = :studentId
        AND s.status IN (:statuses)
        AND s.scheduled_at < :newEnd
        AND s.scheduled_at +
            (s.duration_minutes * INTERVAL '1 minute') > :newStart
    )
    """, nativeQuery = true)
    boolean hasStudentOverlappingSession(
            @Param("studentId") Long studentId,
            @Param("newStart") LocalDateTime newStart,
            @Param("newEnd") LocalDateTime newEnd,
            @Param("statuses") List<String> statuses
    );


    @Query(value = """
    SELECT EXISTS (
        SELECT 1
        FROM mentoring_sessions s
        WHERE s.mentor_id = :mentorId
        AND s.id <> :excludeSessionId
        AND s.status IN (:statuses)
        AND s.scheduled_at < :newEnd
        AND s.scheduled_at +
            (s.duration_minutes * INTERVAL '1 minute') > :newStart
    )
    """, nativeQuery = true)
    boolean hasMentorOverlappingSessionExcluding(
            @Param("mentorId") Long mentorId,
            @Param("excludeSessionId") Long excludeSessionId,
            @Param("newStart") LocalDateTime newStart,
            @Param("newEnd") LocalDateTime newEnd,
            @Param("statuses") List<String> statuses
    );

    @Query(value = """
    SELECT EXISTS (
        SELECT 1
        FROM mentoring_sessions s
        WHERE s.student_id = :studentId
        AND s.id <> :excludeSessionId
        AND s.status IN (:statuses)
        AND s.scheduled_at < :newEnd
        AND s.scheduled_at +
            (s.duration_minutes * INTERVAL '1 minute') > :newStart
    )
    """, nativeQuery = true)
    boolean hasStudentOverlappingSessionExcluding(
            @Param("studentId") Long studentId,
            @Param("excludeSessionId") Long excludeSessionId,
            @Param("newStart") LocalDateTime newStart,
            @Param("newEnd") LocalDateTime newEnd,
            @Param("statuses") List<String> statuses
    );
    List<MentoringSession> findByStatusInAndScheduledAtLessThanEqual(
            List<SessionStatus> statuses,
            LocalDateTime expiryCutoff
    );

}
