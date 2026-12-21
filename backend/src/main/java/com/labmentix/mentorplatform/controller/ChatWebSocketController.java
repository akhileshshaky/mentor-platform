
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.ChatMessageRequest;
import com.labmentix.mentorplatform.dto.ChatMessageResponse;
import com.labmentix.mentorplatform.service.ChatService;

import jakarta.validation.Valid;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

@Controller
public class ChatWebSocketController {

    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatWebSocketController(
            ChatService chatService,
            SimpMessagingTemplate messagingTemplate) {

        this.chatService = chatService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/chat.send")
    public void sendMessage(
            @Valid @Payload ChatMessageRequest request,
            Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AccessDeniedException("Authentication required");
        }

        ChatMessageResponse response =
                chatService.sendMessage(
                        request,
                        authentication.getName()
                );

        messagingTemplate.convertAndSend(
                "/topic/session/" + response.getSessionId(),
                response
        );
    }
}
