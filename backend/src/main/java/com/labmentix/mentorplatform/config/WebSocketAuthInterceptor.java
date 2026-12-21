
package com.labmentix.mentorplatform.config;

import com.labmentix.mentorplatform.Security.jwt.JwtService;
import com.labmentix.mentorplatform.Security.service.CustomUserDetailsService;
import com.labmentix.mentorplatform.service.SessionAccessService;

import io.jsonwebtoken.JwtException;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;

import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class WebSocketAuthInterceptor
        implements ChannelInterceptor {

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final SessionAccessService sessionAccessService;

    private static final Pattern SESSION_TOPIC =
            Pattern.compile(
                    "^/topic/session/(\\d+)(?:/video)?$"
            );
    private static final Pattern APP_DESTINATION =
            Pattern.compile("^/app/(chat\\.send|code|video\\.signal)$");

    public WebSocketAuthInterceptor(
            JwtService jwtService,
            CustomUserDetailsService userDetailsService,
            SessionAccessService sessionAccessService) {

        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.sessionAccessService = sessionAccessService;
    }

    @Override
    public Message<?> preSend(
            Message<?> message,
            MessageChannel channel) {

        StompHeaderAccessor accessor =
                MessageHeaderAccessor.getAccessor(
                        message,
                        StompHeaderAccessor.class
                );

        if (accessor == null) {
            throw new MessagingException(
                    "Invalid STOMP message"
            );
        }

        StompCommand command = accessor.getCommand();

        // JWT authentication.
        if (StompCommand.CONNECT.equals(command)) {

            String authHeader =
                    accessor.getFirstNativeHeader(
                            "Authorization"
                    );

            if (authHeader == null ||
                    !authHeader.startsWith("Bearer ")) {

                throw new MessagingException(
                        "Missing JWT token"
                );
            }

            String token = authHeader.substring(7);

            try {

                String email =
                        jwtService.extractEmail(token);

                UserDetails userDetails =
                        userDetailsService
                                .loadUserByUsername(email);

                if (!jwtService.isTokenValid(
                        token, email)) {

                    throw new MessagingException(
                            "Invalid or expired JWT"
                    );
                }

                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(
                                userDetails,
                                null,
                                userDetails.getAuthorities()
                        );

                accessor.setUser(authentication);

            } catch (JwtException |
                     IllegalArgumentException ex) {

                throw new MessagingException(
                        "Invalid JWT token",
                        ex
                );
            }
        }

        // Authenticated subscriptions.
        if (StompCommand.SUBSCRIBE.equals(command)) {

            Principal principal = accessor.getUser();

            String destination =
                    accessor.getDestination();

            if (principal == null ||
                    destination == null) {

                throw new MessagingException(
                        "Unauthenticated subscription"
                );
            }

            Matcher matcher =
                    SESSION_TOPIC.matcher(destination);

            if (!matcher.matches()) {

                throw new MessagingException(
                        "Subscription not allowed"
                );
            }

            Long sessionId =
                    Long.parseLong(matcher.group(1));

            if (!sessionAccessService.canAccessSession(
                    sessionId,
                    principal.getName())) {

                throw new MessagingException(
                        "You are not authorized to access this session"
                );
            }
        }

        // Authenticated application sends only.
        // Authenticated application sends only.
        if (StompCommand.SEND.equals(command)) {

            Principal principal = accessor.getUser();

            String destination = accessor.getDestination();

            if (principal == null || destination == null) {
                throw new MessagingException(
                        "Unauthenticated message"
                );
            }

            if (!APP_DESTINATION.matcher(destination).matches()) {
                throw new MessagingException(
                        "Application destination not allowed"
                );
            }
        }

        return message;
    }
}
