
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.ChatMessageRequest;
import com.labmentix.mentorplatform.dto.ChatMessageResponse;
import com.labmentix.mentorplatform.service.ChatService;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    @PostMapping("/messages")
    public ResponseEntity<ChatMessageResponse> sendMessage(
            @Valid @RequestBody ChatMessageRequest request,
            Authentication authentication) {

        ChatMessageResponse response =
                chatService.sendMessage(
                        request,
                        authentication.getName()
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> getChatHistory(
            @PathVariable Long sessionId,
            Authentication authentication) {

        return ResponseEntity.ok(
                chatService.getChatHistory(
                        sessionId,
                        authentication.getName()
                )
        );
    }
}
