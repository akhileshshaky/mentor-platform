
package com.labmentix.mentorplatform.dto;

import tools.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public class VideoSignalRequest {

    @NotNull
    private Long sessionId;

    @NotBlank
    @Pattern(
            regexp = "JOIN|OFFER|ANSWER|ICE_CANDIDATE|HANGUP"
    )
    private String type;

    private JsonNode payload;

    public Long getSessionId() {
        return sessionId;
    }

    public void setSessionId(Long sessionId) {
        this.sessionId = sessionId;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public JsonNode getPayload() {
        return payload;
    }

    public void setPayload(JsonNode payload) {
        this.payload = payload;
    }
}
