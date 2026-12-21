
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.VideoSignalRequest;
import com.labmentix.mentorplatform.dto.VideoSignalResponse;
import com.labmentix.mentorplatform.service.SessionAccessService;

import jakarta.validation.Valid;

import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;

import org.springframework.stereotype.Controller;

@Controller
public class VideoSignalController {

    private final SimpMessagingTemplate messagingTemplate;
    private final SessionAccessService sessionAccessService;

    public VideoSignalController(
            SimpMessagingTemplate messagingTemplate,
            SessionAccessService sessionAccessService) {

        this.messagingTemplate = messagingTemplate;
        this.sessionAccessService = sessionAccessService;
    }


    @MessageMapping("/video.signal")
    public void handleVideoSignal(
            @Valid @Payload VideoSignalRequest request,
            Authentication authentication) {

        if (authentication == null ||
                !authentication.isAuthenticated()) {

            throw new AccessDeniedException(
                    "Authentication required"
            );
        }

        String senderEmail = authentication.getName();

        System.out.println(
                "VIDEO SIGNAL RECEIVED BY BACKEND: "
                        + request.getType()
                        + " | Session: "
                        + request.getSessionId()
                        + " | User: "
                        + senderEmail
        );

        if (!sessionAccessService.canCollaborate(
                request.getSessionId(),
                senderEmail)) {

            throw new AccessDeniedException(
                    "You cannot send video signals in this session"
            );
        }

        if (!"JOIN".equals(request.getType())
                && !"HANGUP".equals(request.getType())
                && request.getPayload() == null) {

            throw new IllegalArgumentException(
                    "Video signal payload is required"
            );
        }

        VideoSignalResponse response =
                new VideoSignalResponse(
                        request.getSessionId(),
                        request.getType(),
                        request.getPayload(),
                        senderEmail
                );

        messagingTemplate.convertAndSend(
                "/topic/session/"
                        + request.getSessionId()
                        + "/video",
                response
        );

        System.out.println(
                "VIDEO SIGNAL BROADCAST SUCCESS: "
                        + request.getType()
        );
    }
}
