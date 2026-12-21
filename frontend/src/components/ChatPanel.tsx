
"use client";

import { useEffect, useRef, useState } from "react";

import {
    connectWebSocket,
    subscribeToSession,
} from "@/lib/websocket";

import { authenticatedFetch } from "@/lib/auth";

import type {
    Client,
    StompSubscription,
} from "@stomp/stompjs";

interface ChatMessage {
    id: number;
    sessionId: number;
    senderId: number;
    senderName: string;
    content: string;
    type: string;
    createdAt: string;
}

interface ChatPanelProps {
    sessionId: number;
}

function mergeMessages(
    existing: ChatMessage[],
    incoming: ChatMessage[]
): ChatMessage[] {
    const unique = new Map<number, ChatMessage>();

    [...existing, ...incoming].forEach((item) => {
        unique.set(item.id, item);
    });

    return Array.from(unique.values()).sort(
        (a, b) =>
            new Date(a.createdAt).getTime() -
            new Date(b.createdAt).getTime()
    );
}

export default function ChatPanel({
                                      sessionId,
                                  }: ChatPanelProps) {
    const clientRef = useRef<Client | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [message, setMessage] = useState("");
    const [connected, setConnected] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        let subscription: StompSubscription | undefined;

        const initializeChat = async () => {
            try {
                setLoadingHistory(true);
                setError("");

                // Establish WebSocket connection.
                const client = await connectWebSocket((err) => {
                    console.error("Chat WebSocket error:", err);

                    if (active) {
                        setError("WebSocket connection error");
                    }
                });

                if (!active) return;

                clientRef.current = client;
                setConnected(true);

                // Subscribe before fetching history to avoid missing
                // messages arriving during the history request.
                subscription = subscribeToSession(
                    client,
                    sessionId,
                    (frame) => {
                        try {
                            const received: ChatMessage =
                                JSON.parse(frame.body);

                            if (!active) return;

                            setMessages((previous) =>
                                mergeMessages(previous, [received])
                            );
                        } catch (err) {
                            console.error(
                                "Unable to parse chat message:",
                                err
                            );
                        }
                    }
                );

                // Load previously saved messages from backend.
                const response = await authenticatedFetch(
                    `/api/chat/sessions/${sessionId}/messages`
                );

                if (!response.ok) {
                    const errorText = await response.text();

                    throw new Error(
                        errorText || "Unable to load chat history."
                    );
                }

                const history: ChatMessage[] =
                    await response.json();

                if (!active) return;

                setMessages((previous) =>
                    mergeMessages(previous, history)
                );

                console.log(
                    "Chat history loaded:",
                    history.length
                );

            } catch (err) {
                console.error("Chat initialization failed:", err);

                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to initialize chat."
                    );
                }
            } finally {
                if (active) {
                    setLoadingHistory(false);
                }
            }
        };

        void initializeChat();

        return () => {
            active = false;
            subscription?.unsubscribe();
            clientRef.current = null;
        };
    }, [sessionId]);

    // Auto-scroll to latest message.
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "end",
        });
    }, [messages]);

    // Send message.
    const sendMessage = () => {
        const client = clientRef.current;
        const content = message.trim();

        if (!client?.connected) {
            setError("WebSocket is not connected");
            return;
        }

        if (!content) return;

        try {
            client.publish({
                destination: "/app/chat.send",
                body: JSON.stringify({
                    sessionId,
                    content,
                    type: "CHAT",
                }),
            });

            setMessage("");
            setError("");

        } catch (err) {
            console.error("Message sending failed:", err);
            setError("Unable to send message");
        }
    };

    return (
        <section className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900 p-3">

            {/* CHAT HEADER */}
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">
                    Mentor - Student Chat
                </h2>

                <span
                    className={`shrink-0 text-xs font-medium ${
                        connected
                            ? "text-green-400"
                            : "text-red-400"
                    }`}
                >
                    <span className="mr-1">●</span>
                    {connected ? "Connected" : "Disconnected"}
                </span>
            </div>

            {/* ERROR MESSAGE */}
            {error && (
                <p className="mb-2 shrink-0 text-xs text-red-400">
                    {error}
                </p>
            )}

            {/* MESSAGE DISPLAY AREA */}
            <div className="mb-2 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950 p-2">

                {loadingHistory ? (
                    <div className="flex flex-1 items-center justify-center">
                        <p className="text-center text-xs text-gray-500">
                            Loading chat history...
                        </p>
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center">
                        <p className="text-center text-xs text-gray-500">
                            No new messages. Start the conversation!
                        </p>
                    </div>
                ) : (
                    messages.map((item) => (
                        <div
                            key={item.id}
                            className="shrink-0 rounded-lg bg-gray-800 p-2"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-blue-400">
                                    {item.senderName}
                                </p>

                                <p className="shrink-0 text-[10px] text-gray-500">
                                    {new Date(
                                        item.createdAt
                                    ).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    })}
                                </p>
                            </div>

                            <p className="mt-1 break-words text-sm text-white">
                                {item.content}
                            </p>
                        </div>
                    ))
                )}

                <div ref={messagesEndRef} />
            </div>

            {/* MESSAGE INPUT */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                }}
                className="flex shrink-0 items-center gap-2"
            >
                <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type your message..."
                    autoComplete="off"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-800 px-3 text-sm text-white outline-none placeholder:text-gray-400 focus:border-blue-500"
                />

                <button
                    type="submit"
                    disabled={!connected || !message.trim()}
                    className="h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Send
                </button>
            </form>

        </section>
    );
}
