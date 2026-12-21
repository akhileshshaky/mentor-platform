
package com.labmentix.mentorplatform.Security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long expiration;
    private final long collaborationExpiration;

    public JwtService(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.expiration}") long expiration,
            @Value("${jwt.collaboration.expiration:300000}")
            long collaborationExpiration) {

        this.signingKey = Keys.hmacShaKeyFor(
                Decoders.BASE64.decode(secret)
        );

        this.expiration = expiration;
        this.collaborationExpiration = collaborationExpiration;
    }

    // Existing login JWT
    public String generateToken(String email) {

        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expiration);

        return Jwts.builder()
                .subject(email)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(signingKey)
                .compact();
    }

    // New short-lived collaboration token
    public String generateCollaborationToken(
            String email,
            Long sessionId) {

        Date now = new Date();

        Date expiryDate = new Date(
                now.getTime() + collaborationExpiration
        );

        return Jwts.builder()
                .subject(email)
                .claim("tokenType", "COLLABORATION")
                .claim("sessionId", sessionId)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(signingKey)
                .compact();
    }

    // Temporary mentor permission for completed session editing
    public String generateCompletedEditToken(
            String email,
            Long sessionId) {

        Date now = new Date();

        Date expiryDate = new Date(
                now.getTime() + collaborationExpiration
        );

        return Jwts.builder()
                .subject(email)
                .claim("tokenType", "COLLABORATION")
                .claim("sessionId", sessionId)
                .claim("completedEdit", true)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(signingKey)
                .compact();
    }

    // Validate collaboration token and return authorized email

    public String validateCollaborationToken(
            String token,
            Long expectedSessionId) {

        if (token == null || token.isBlank()
                || expectedSessionId == null
                || expectedSessionId <= 0) {
            return null;
        }

        try {
            Claims claims = extractClaims(token);

            String tokenType = claims.get("tokenType", String.class);
            Object sessionClaim = claims.get("sessionId");
            String email = claims.getSubject();

            if (!"COLLABORATION".equals(tokenType)
                    || !(sessionClaim instanceof Number)
                    || email == null
                    || email.isBlank()) {
                return null;
            }

            Number sessionNumber = (Number) sessionClaim;

            if (sessionNumber.longValue() != expectedSessionId) {
                return null;
            }

            return email;

        } catch (JwtException | IllegalArgumentException ex) {
            return null;
        }
    }

    public boolean isCompletedEditToken(
            String token,
            Long expectedSessionId) {

        if (token == null || token.isBlank()
                || expectedSessionId == null) {
            return false;
        }

        try {
            Claims claims = extractClaims(token);

            Number sessionClaim =
                    claims.get("sessionId", Number.class);

            return "COLLABORATION".equals(
                    claims.get("tokenType", String.class))
                    && sessionClaim != null
                    && sessionClaim.longValue() == expectedSessionId
                    && Boolean.TRUE.equals(
                    claims.get("completedEdit", Boolean.class))
                    && claims.getExpiration().after(new Date());

        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }


    public String extractEmail(String token) {
        return extractClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, String email) {

        final String tokenEmail = extractEmail(token);

        return tokenEmail.equals(email)
                && extractClaims(token)
                .getExpiration()
                .after(new Date());
    }

    private Claims extractClaims(String token) {

        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
