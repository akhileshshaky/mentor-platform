
package com.labmentix.mentorplatform.dto;

import com.labmentix.mentorplatform.enums.MessageType;
import java.time.LocalDateTime;

public class ChatMessageResponse {

    private Long id;
    private Long sessionId;
    private Long senderId;
    private String senderName;
    private String content;
    private MessageType type;
    private LocalDateTime createdAt;

    public ChatMessageResponse() {
    }

    public ChatMessageResponse(
            Long id,
            Long sessionId,
            Long senderId,
            String senderName,
            String content,
            MessageType type,
            LocalDateTime createdAt) {

        this.id = id;
        this.sessionId = sessionId;
        this.senderId = senderId;
        this.senderName = senderName;
        this.content = content;
        this.type = type;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public Long getSenderId() {
        return senderId;
    }

    public String getSenderName() {
        return senderName;
    }

    public String getContent() {
        return content;
    }

    public MessageType getType() {
        return type;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
