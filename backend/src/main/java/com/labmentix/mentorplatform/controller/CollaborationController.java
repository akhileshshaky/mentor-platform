
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.Security.jwt.JwtService;
import com.labmentix.mentorplatform.service.SessionAccessService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/collaboration")
public class CollaborationController {

    private final JwtService jwtService;
    private final SessionAccessService sessionAccessService;

    public CollaborationController(
            JwtService jwtService,
            SessionAccessService sessionAccessService) {

        this.jwtService = jwtService;
        this.sessionAccessService = sessionAccessService;
    }

    @PostMapping("/sessions/{sessionId}/token")
    public ResponseEntity<Map<String, String>> generateToken(
            @PathVariable Long sessionId,
            Authentication authentication) {

        if (authentication == null
                || !authentication.isAuthenticated()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        String email = authentication.getName();

        boolean allowed =
                sessionAccessService.canCollaborate(
                        sessionId,
                        email
                );

        if (!allowed) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You are not allowed to collaborate in this session"
            );
        }

        String token =
                jwtService.generateCollaborationToken(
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
}
