
package com.labmentix.mentorplatform.service;

import com.labmentix.mentorplatform.dto.ChatMessageRequest;
import com.labmentix.mentorplatform.dto.ChatMessageResponse;
import com.labmentix.mentorplatform.entity.ChatMessage;
import com.labmentix.mentorplatform.entity.MentoringSession;
import com.labmentix.mentorplatform.entity.User;
import com.labmentix.mentorplatform.enums.MessageType;
import com.labmentix.mentorplatform.repository.ChatMessageRepository;
import com.labmentix.mentorplatform.repository.SessionRepository;
import com.labmentix.mentorplatform.repository.UserRepository;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ChatService {

    private final ChatMessageRepository chatMessageRepository;
    private final SessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final SessionAccessService sessionAccessService;

    public ChatService(
            ChatMessageRepository chatMessageRepository,
            SessionRepository sessionRepository,
            UserRepository userRepository,
            SessionAccessService sessionAccessService) {

        this.chatMessageRepository = chatMessageRepository;
        this.sessionRepository = sessionRepository;
        this.userRepository = userRepository;
        this.sessionAccessService = sessionAccessService;
    }

    @Transactional
    public ChatMessageResponse sendMessage(
            ChatMessageRequest request,
            String senderEmail) {

        if (!sessionAccessService.canCollaborate(
                request.getSessionId(), senderEmail)) {
            throw new AccessDeniedException(
                    "You cannot send messages in this session");
        }

        MentoringSession session = sessionRepository
                .findById(request.getSessionId())
                .orElseThrow(() ->
                        new IllegalArgumentException("Session not found"));

        User sender = userRepository.findByEmail(senderEmail)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found"));

        MessageType type = request.getType();

        if (type == MessageType.SYSTEM) {
            throw new IllegalArgumentException(
                    "SYSTEM messages cannot be sent by users");
        }

        String content = request.getContent().trim();

        if (content.isEmpty()) {
            throw new IllegalArgumentException(
                    "Message cannot be empty");
        }

        ChatMessage message = new ChatMessage();
        message.setSession(session);
        message.setSender(sender);
        message.setContent(content);
        message.setType(type);

        ChatMessage saved = chatMessageRepository.save(message);

        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getChatHistory(
            Long sessionId,
            String email) {

        if (!sessionAccessService.canReadCollaboration(
                sessionId, email)) {
            throw new AccessDeniedException(
                    "You cannot access this chat");
        }

        return chatMessageRepository
                .findBySession_IdOrderByCreatedAtAsc(sessionId)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    private ChatMessageResponse mapToResponse(ChatMessage message) {

        return new ChatMessageResponse(
                message.getId(),
                message.getSession().getId(),
                message.getSender().getId(),
                message.getSender().getName(),
                message.getContent(),
                message.getType(),
                message.getCreatedAt()
        );
    }
}
