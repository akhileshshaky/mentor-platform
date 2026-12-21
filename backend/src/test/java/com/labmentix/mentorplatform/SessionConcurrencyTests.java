package com.labmentix.mentorplatform;

import com.labmentix.mentorplatform.dto.CreateSessionRequest;
import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.UserRole;
import com.labmentix.mentorplatform.repository.SessionRepository;
import com.labmentix.mentorplatform.repository.UserRepository;
import com.labmentix.mentorplatform.service.SessionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDateTime;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class SessionConcurrencyTests {

    @Autowired
    private SessionService sessionService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SessionRepository sessionRepository;

    @BeforeEach
    void cleanDatabase() {
        sessionRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void onlyOneBookingShouldSucceedWhenSameMentorReceivesConcurrentRequests()
            throws Exception {

        User mentor = createUser("Mentor One", "mentor-one@test.com", UserRole.MENTOR);
        User studentOne = createUser("Student One", "student-one@test.com", UserRole.STUDENT);
        User studentTwo = createUser("Student Two", "student-two@test.com", UserRole.STUDENT);

        LocalDateTime slot = LocalDateTime.now().plusHours(2);

        boolean[] outcomes = runConcurrentBookings(
                bookingRequest(studentOne.getId(), slot),
                "mentor-one@test.com",
                bookingRequest(studentTwo.getId(), slot),
                "mentor-one@test.com"
        );

        assertEquals(1, countSuccesses(outcomes),
                "Exactly one request should book the mentor's overlapping slot");
        assertEquals(1, sessionRepository.count(),
                "Only one session should be stored for the overlapping slot");
    }

    @Test
    void onlyOneBookingShouldSucceedWhenSameStudentReceivesConcurrentRequests()
            throws Exception {

        User mentorOne = createUser("Mentor One", "mentor-one@test.com", UserRole.MENTOR);
        User mentorTwo = createUser("Mentor Two", "mentor-two@test.com", UserRole.MENTOR);
        User student = createUser("Student One", "student-one@test.com", UserRole.STUDENT);

        LocalDateTime slot = LocalDateTime.now().plusHours(3);

        boolean[] outcomes = runConcurrentBookings(
                bookingRequest(student.getId(), slot),
                "mentor-one@test.com",
                bookingRequest(student.getId(), slot),
                "mentor-two@test.com"
        );

        assertEquals(1, countSuccesses(outcomes),
                "Exactly one request should book the student's overlapping slot");
        assertEquals(1, sessionRepository.count(),
                "Only one session should be stored for the overlapping slot");
    }

    private User createUser(String name, String email, UserRole role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        // This service test does not authenticate users; the entity only requires a non-null value.
        user.setPassword("test-password");
        user.setRole(role);
        return userRepository.saveAndFlush(user);
    }

    private CreateSessionRequest bookingRequest(Long studentId, LocalDateTime scheduledAt) {
        CreateSessionRequest request = new CreateSessionRequest();
        request.setStudentId(studentId);
        request.setScheduledAt(scheduledAt);
        request.setDurationMinutes(30);
        return request;
    }

    private boolean[] runConcurrentBookings(
            CreateSessionRequest firstRequest,
            String firstMentorEmail,
            CreateSessionRequest secondRequest,
            String secondMentorEmail) throws Exception {

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        try {
            Future<Boolean> first = executor.submit(() ->
                    attemptBooking(firstRequest, firstMentorEmail, ready, start));
            Future<Boolean> second = executor.submit(() ->
                    attemptBooking(secondRequest, secondMentorEmail, ready, start));

            assertTrue(ready.await(10, TimeUnit.SECONDS),
                    "Both booking threads should become ready");

            start.countDown();

            return new boolean[] {
                    first.get(30, TimeUnit.SECONDS),
                    second.get(30, TimeUnit.SECONDS)
            };
        } finally {
            start.countDown();
            executor.shutdownNow();
            assertTrue(executor.awaitTermination(10, TimeUnit.SECONDS),
                    "Booking test threads should terminate");
        }
    }

    private boolean attemptBooking(
            CreateSessionRequest request,
            String mentorEmail,
            CountDownLatch ready,
            CountDownLatch start) throws InterruptedException {

        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Timed out waiting for concurrent start");
        }

        try {
            sessionService.createSession(request, mentorEmail);
            return true;
        } catch (IllegalArgumentException expectedConflict) {
            return false;
        }
    }

    private long countSuccesses(boolean[] outcomes) {
        long successes = 0;
        for (boolean outcome : outcomes) {
            if (outcome) {
                successes++;
            }
        }
        return successes;
    }
}
