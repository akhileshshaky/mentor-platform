
package com.labmentix.mentorplatform.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.labmentix.mentorplatform.dto.CodeExecutionRequest;
import com.labmentix.mentorplatform.service.SessionAccessService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/sessions")
public class CodeExecutionController {

    private static final int MAX_CODE_LENGTH = 20_000;
    private static final int MAX_STDIN_LENGTH = 4_000;

    private final SessionAccessService sessionAccessService;
    private final String executionServiceUrl;
    private final String apiKey;

    public CodeExecutionController(
            SessionAccessService sessionAccessService,
            @Value("${app.code-execution.url:https://api.onlinecompiler.io}")
            String executionServiceUrl,
            @Value("${ONLINECOMPILER_API_KEY:}")
            String apiKey) {

        this.sessionAccessService = sessionAccessService;
        this.executionServiceUrl = executionServiceUrl;
        this.apiKey = apiKey;
    }

    @PostMapping("/{sessionId}/execute")
    public Map<String, Object> executeCode(
            @PathVariable Long sessionId,
            @RequestBody CodeExecutionRequest request,
            Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        if (apiKey == null || apiKey.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Code execution service is not configured"
            );
        }

        String email = authentication.getName();

        if (!sessionAccessService.canCollaborate(sessionId, email)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only participants in an active session can run code"
            );
        }

        if (request == null
                || request.language() == null
                || request.code() == null
                || request.code().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Language and code are required"
            );
        }

        String language = request.language().toLowerCase();
        String code = request.code();

        String stdin = request.stdin() == null ? "" : request.stdin();

        if (!language.equals("javascript") && !language.equals("python")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Only JavaScript and Python are supported"
            );
        }

        if (code.length() > MAX_CODE_LENGTH
                || stdin.length() > MAX_STDIN_LENGTH) {

            throw new ResponseStatusException(
                    HttpStatus.PAYLOAD_TOO_LARGE,
                    "Code or input exceeds the allowed size"
            );
        }

        Map<String, Object> payload = Map.of(
                "language", language,
                "version", "*",
                "files", new Object[]{
                        Map.of("name",
                                language.equals("python") ? "main.py" : "main.js",
                                "content", code)
                },
                "stdin", stdin,
                "run_timeout", 5000
        );

        SimpleClientHttpRequestFactory requestFactory =
                new SimpleClientHttpRequestFactory();

        requestFactory.setConnectTimeout(Duration.ofSeconds(10));
        requestFactory.setReadTimeout(Duration.ofSeconds(45));

        RestClient client = RestClient.builder()
                .baseUrl(executionServiceUrl)
                .requestFactory(requestFactory)
                .build();

        try {
            JsonNode response = client.post()
                    .uri("/api/v2/piston/execute")
                    .header("Authorization", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(JsonNode.class);

            if (response == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Execution service returned an empty response"
                );
            }

            JsonNode run = response.path("run");

            return Map.of(
                    "stdout", run.path("stdout").asText(""),
                    "stderr", run.path("stderr").asText(""),
                    "compileOutput", "",
                    "exitCode",
                    run.path("code").isNumber()
                            ? run.path("code").asInt()
                            : -1,
                    "signal", run.path("signal").asText("")
            );

        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Code execution service is temporarily unavailable",
                    exception
            );
        }
    }
}
