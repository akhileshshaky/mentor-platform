
package com.labmentix.mentorplatform.dto;

public record CodeExecutionRequest(
        String language,
        String code,
        String stdin
) {
}
