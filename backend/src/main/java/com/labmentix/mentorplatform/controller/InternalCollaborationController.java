
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.Security.jwt.JwtService;
import com.labmentix.mentorplatform.service.SessionAccessService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

@RestController
@RequestMapping("/api/internal/collaboration")
public class InternalCollaborationController {

    private final JwtService jwtService;
    private final SessionAccessService sessionAccessService;
    private final String serviceSecret;

    public InternalCollaborationController(
            JwtService jwtService,
            SessionAccessService sessionAccessService,
            @Value("${COLLAB_SERVICE_SECRET}") String serviceSecret) {

        this.jwtService = jwtService;
        this.sessionAccessService = sessionAccessService;
        this.serviceSecret = serviceSecret;
    }


    @PostMapping("/sessions/{sessionId}/validate")
    public ResponseEntity<Map<String, Object>> validate(
            @PathVariable Long sessionId,
            @RequestHeader("X-Service-Secret") String suppliedSecret,
            @RequestHeader("X-Collaboration-Token") String collaborationToken) {

        boolean validSecret = MessageDigest.isEqual(
                serviceSecret.getBytes(StandardCharsets.UTF_8),
                suppliedSecret.getBytes(StandardCharsets.UTF_8)
        );

        if (!validSecret) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid service credentials"
            );
        }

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

        if (!sessionAccessService.canAccessSession(sessionId, email)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Session access denied"
            );
        }

        boolean completedEditToken =
                jwtService.isCompletedEditToken(
                        collaborationToken,
                        sessionId
                );

        boolean canEdit;

        if (completedEditToken) {
            canEdit = sessionAccessService.canRequestCompletedEdit(
                    sessionId,
                    email
            );

            if (!canEdit) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Completed session edit permission denied"
                );
            }

        } else if (sessionAccessService.canCollaborate(sessionId, email)) {
            canEdit = true;

        } else if (sessionAccessService.isSessionCompleted(sessionId)) {
            canEdit = false;

        } else {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Session collaboration access denied"
            );
        }

        return ResponseEntity.ok(
                Map.of(
                        "authorized", true,
                        "canEdit", canEdit,
                        "readOnly", !canEdit,
                        "completedEdit", completedEditToken,
                        "email", email,
                        "sessionId", sessionId
                )
        );
    }
}
