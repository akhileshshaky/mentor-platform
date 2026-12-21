
package com.labmentix.mentorplatform.controller;

import com.labmentix.mentorplatform.dto.CodeUpdateMessage;
import com.labmentix.mentorplatform.service.SessionAccessService;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class CodeSyncController {

    private final SimpMessagingTemplate messagingTemplate;
    private final SessionAccessService sessionAccessService;

    public CodeSyncController(
            SimpMessagingTemplate messagingTemplate,
            SessionAccessService sessionAccessService) {

        this.messagingTemplate = messagingTemplate;
        this.sessionAccessService = sessionAccessService;
    }

    @MessageMapping("/code")
    public void syncCode(
            @Payload CodeUpdateMessage message,
            Principal principal) {

        if (principal == null) {
            throw new MessagingException("User is not authenticated");
        }

        if (message == null
                || message.getSessionId() == null
                || message.getLanguage() == null
                || message.getCode() == null) {

            throw new MessagingException("Invalid code update message");
        }

        String language = message.getLanguage().toLowerCase();

        if (!language.equals("javascript")
                && !language.equals("python")) {

            throw new MessagingException("Unsupported programming language");
        }

        if (message.getCode().length() > 100000) {
            throw new MessagingException("Code size limit exceeded");
        }

        System.out.println(
                "CODE UPDATE RECEIVED | User: "
                        + principal.getName()
                        + " | Session: "
                        + message.getSessionId()
        );

        boolean authorized =
                sessionAccessService.canCollaborate(
                        message.getSessionId(),
                        principal.getName()
                );

        if (!authorized) {
            throw new MessagingException(
                    "You cannot edit code in this session");
        }

        messagingTemplate.convertAndSend(
                "/topic/session/" + message.getSessionId(),
                message
        );
        System.out.println(
                "CODE BROADCAST SUCCESS | Session: "
                        + message.getSessionId()
        );
    }
}
