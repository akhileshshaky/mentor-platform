
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.CreateSessionRequest;
import com.labmentix.mentorplatform.dto.SessionResponse;
import com.labmentix.mentorplatform.service.SessionService;

import jakarta.validation.Valid;
import com.labmentix.mentorplatform.dto.UpdateSessionScheduleRequest;
import com.labmentix.mentorplatform.Security.jwt.JwtService;
import com.labmentix.mentorplatform.service.SessionAccessService;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;


import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sessions")
public class SessionController {

    private final SessionService sessionService;

    private final JwtService jwtService;
    private final SessionAccessService sessionAccessService;



    public SessionController(
            SessionService sessionService,
            JwtService jwtService,
            SessionAccessService sessionAccessService) {

        this.sessionService = sessionService;
        this.jwtService = jwtService;
        this.sessionAccessService = sessionAccessService;
    }


    @PostMapping
    public ResponseEntity<SessionResponse> createSession(
            @Valid @RequestBody CreateSessionRequest request,
            Authentication authentication) {

        SessionResponse response = sessionService.createSession(
                request,
                authentication.getName()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    @GetMapping
    public ResponseEntity<List<SessionResponse>> getMySessions(
            Authentication authentication) {

        List<SessionResponse> sessions =
                sessionService.getMySessions(authentication.getName());

        return ResponseEntity.ok(sessions);
    }


    @GetMapping("/{sessionId}")
    public ResponseEntity<SessionResponse> getSessionById(
            @PathVariable Long sessionId,
            Authentication authentication) {

        SessionResponse response = sessionService.getSessionById(
                sessionId,
                authentication.getName()
        );

        return ResponseEntity.ok(response);
    }


    @PatchMapping("/{sessionCode}/start")
    public ResponseEntity<SessionResponse> startSession(
            @PathVariable String sessionCode,
            Authentication authentication) {

        SessionResponse response = sessionService.startSession(
                sessionCode,
                authentication.getName()
        );

        return ResponseEntity.ok(response);
    }
    @PostMapping("/{sessionCode}/join")
    public ResponseEntity<SessionResponse> joinSession(
            @PathVariable String sessionCode,
            Authentication authentication) {

        SessionResponse response = sessionService.joinSession(
                sessionCode,
                authentication.getName()
        );

        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{sessionCode}/end")
    public ResponseEntity<SessionResponse> endSession(
            @PathVariable String sessionCode,
            Authentication authentication) {

        SessionResponse response = sessionService.endSession(
                sessionCode,
                authentication.getName()
        );

        return ResponseEntity.ok(response);
    }


    @DeleteMapping("/{sessionCode}")
    public ResponseEntity<Void> deleteSession(
            @PathVariable String sessionCode,
            Authentication authentication) {

        sessionService.deleteSession(
                sessionCode,
                authentication.getName()
        );

        return ResponseEntity.noContent().build();
    }


    @PostMapping("/{sessionId}/collaboration-token")
    public ResponseEntity<Map<String, String>> generateCollaborationToken(
            @PathVariable Long sessionId,
            Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        String email = authentication.getName();

        boolean authorized = sessionAccessService.canReadCollaboration(
                sessionId,
                email
        );


        if (!authorized) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You are not authorized to collaborate in this session"
            );
        }

        String token = jwtService.generateCollaborationToken(
                email,
                sessionId
        );

        return ResponseEntity.ok(
                Map.of(
                        "token", token,
                        "tokenType", "COLLABORATION"
                )
        );
    }


    @PostMapping("/{sessionId}/validate-collaboration")
    public ResponseEntity<Map<String, String>> validateCollaboration(
            @PathVariable Long sessionId,
            @RequestHeader("X-Collaboration-Token") String collaborationToken) {

        String email = jwtService.validateCollaborationToken(
                collaborationToken,
                sessionId
        );

        if (email == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid collaboration token"
            );
        }

        boolean authorized = sessionAccessService.canCollaborate(
                sessionId,
                email
        );

        if (!authorized) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Collaboration access denied"
            );
        }

        return ResponseEntity.ok(
                Map.of(
                        "email", email,
                        "sessionId", sessionId.toString(),
                        "authorized", "true"
                )
        );
    }

    @PutMapping("/{sessionId}/schedule")
    public ResponseEntity<SessionResponse> updateSessionSchedule(
            @PathVariable Long sessionId,
            @Valid @RequestBody UpdateSessionScheduleRequest request,
            Authentication authentication) {

        SessionResponse response = sessionService.updateSessionSchedule(
                sessionId,
                request,
                authentication.getName()
        );

        return ResponseEntity.ok(response);
    }

    @PostMapping("/{sessionId}/completed-edit-token")
    public ResponseEntity<Map<String, String>> generateCompletedEditToken(
            @PathVariable Long sessionId,
            Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        String email = authentication.getName();

        boolean authorized =
                sessionAccessService.canRequestCompletedEdit(
                        sessionId,
                        email
                );

        if (!authorized) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the session mentor can request completed-session editing"
            );
        }

        String token = jwtService.generateCompletedEditToken(
                email,
                sessionId
        );

        return ResponseEntity.ok(
                Map.of(
                        "token", token,
                        "tokenType", "COMPLETED_EDIT"
                )
        );
    }


}
