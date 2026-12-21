
package com.labmentix.mentorplatform.dto;

import tools.jackson.databind.JsonNode;

public class VideoSignalResponse {

    private Long sessionId;
    private String type;
    private JsonNode payload;
    private String senderEmail;

    public VideoSignalResponse(
            Long sessionId,
            String type,
            JsonNode payload,
            String senderEmail) {

        this.sessionId = sessionId;
        this.type = type;
        this.payload = payload;
        this.senderEmail = senderEmail;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public String getType() {
        return type;
    }

    public JsonNode getPayload() {
        return payload;
    }

    public String getSenderEmail() {
        return senderEmail;
    }
}
