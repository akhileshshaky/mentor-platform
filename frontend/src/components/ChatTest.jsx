
import React, { useEffect, useRef, useState } from "react";
import { Client } from "@stomp/stompjs";

const ChatTest = ({ accessToken, sessionId = 7 }) => {
    const clientRef = useRef(null);

    const [connected, setConnected] = useState(false);
    const [messages, setMessages] = useState([]);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (!accessToken) {
            setError("JWT token is missing");
            return;
        }

        const client = new Client({
            brokerURL: "ws://localhost:8080/ws",

            connectHeaders: {
                Authorization: `Bearer ${accessToken}`,
            },

            reconnectDelay: 5000,

            onConnect: () => {
                console.log("WebSocket Connected!");

                setConnected(true);
                setError("");

                client.subscribe(
                    `/topic/session/${sessionId}`,
                    (frame) => {
                        const receivedMessage = JSON.parse(frame.body);

                        console.log("Received:", receivedMessage);

                        setMessages((previous) => [
                            ...previous,
                            receivedMessage,
                        ]);
                    }
                );
            },

            onStompError: (frame) => {
                console.error("STOMP Error:", frame.headers);
                setError(frame.headers.message || "STOMP error");
            },

            onWebSocketError: (event) => {
                console.error("WebSocket Error:", event);
                setError("WebSocket connection failed");
            },

            onDisconnect: () => {
                setConnected(false);
                console.log("WebSocket Disconnected");
            },
        });

        clientRef.current = client;
        client.activate();

        return () => {
            setConnected(false);
            client.deactivate();
            clientRef.current = null;
        };
    }, [accessToken, sessionId]);

    const sendMessage = () => {
        const client = clientRef.current;

        if (!client || !client.connected) {
            setError("WebSocket is not connected");
            return;
        }

        if (!message.trim()) return;

        const payload = {
            sessionId: Number(sessionId),
            content: message.trim(),
            type: "CHAT",
        };

        client.publish({
            destination: "/app/chat.send",
            body: JSON.stringify(payload),
        });

        setMessage("");
        setError("");
    };

    return (
        <div style={{ maxWidth: "600px", margin: "30px auto" }}>
            <h2>Labmentix Real-Time Chat</h2>

            <p>
                Session ID: {sessionId}
            </p>

            <p>
                Connection Status:{" "}
                <strong style={{
                    color: connected ? "green" : "red"
                }}>
                    {connected ? "CONNECTED" : "DISCONNECTED"}
                </strong>
            </p>

            {error && (
                <p style={{ color: "red" }}>
                    {error}
                </p>
            )}

            <div style={{
                border: "1px solid #ccc",
                padding: "15px",
                minHeight: "250px",
                marginBottom: "15px",
                borderRadius: "8px",
            }}>
                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        style={{
                            padding: "10px",
                            marginBottom: "8px",
                            background: "#f1f1f1",
                            borderRadius: "6px",
                        }}
                    >
                        <strong>{msg.senderName}</strong>
                        <p>{msg.content}</p>
                    </div>
                ))}
            </div>

            <div style={{ display: "flex", gap: "8px" }}>
                <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type your message..."
                    onKeyDown={(e) => {
                        if (e.key === "Enter") sendMessage();
                    }}
                    style={{
                        flex: 1,
                        padding: "10px",
                    }}
                />

                <button
                    onClick={sendMessage}
                    disabled={!connected || !message.trim()}
                >
                    Send
                </button>
            </div>
        </div>
    );
};

export default ChatTest;
