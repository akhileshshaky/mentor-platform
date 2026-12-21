
import {
    Client,
    IMessage,
    StompSubscription,
} from "@stomp/stompjs";
import { getAuthToken } from "@/lib/auth";

const WS_URL =
    process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080/ws";

let stompClient: Client | null = null;
let connectionPromise: Promise<Client> | null = null;
let resolveConnection: ((client: Client) => void) | null = null;
let rejectConnection: ((error: Error) => void) | null = null;
let connectionTimeout: ReturnType<typeof setTimeout> | null = null;
let subscriptionCounter = 0;

interface ManagedSubscription {
    id: string;
    destination: string;
    callback: (message: IMessage) => void;
    subscription?: StompSubscription;
}

const subscriptions = new Map<string, ManagedSubscription>();

export type VideoSignalType =
    | "JOIN"
    | "OFFER"
    | "ANSWER"
    | "ICE_CANDIDATE"
    | "HANGUP";

function clearConnectionWait() {
    if (connectionTimeout) {
        clearTimeout(connectionTimeout);
        connectionTimeout = null;
    }
}

function resetConnectionWait() {
    clearConnectionWait();
    connectionPromise = null;
    resolveConnection = null;
    rejectConnection = null;
}

function restoreSubscriptions(client: Client) {
    for (const entry of subscriptions.values()) {
        if (!entry.subscription) {
            entry.subscription = client.subscribe(
                entry.destination,
                entry.callback,
                { id: entry.id }
            );

            console.log("Subscription restored:", entry.destination);
        }
    }
}

function waitForConnection(client: Client): Promise<Client> {
    if (client.connected) {
        return Promise.resolve(client);
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = new Promise<Client>((resolve, reject) => {
        resolveConnection = resolve;
        rejectConnection = reject;

        connectionTimeout = setTimeout(() => {
            const rejectCurrent = rejectConnection;
            resetConnectionWait();
            rejectCurrent?.(
                new Error("WebSocket connection timed out. Check backend.")
            );
        }, 20000);
    });

    return connectionPromise;
}

export function connectWebSocket(
    onError?: (error: unknown) => void
): Promise<Client> {
    if (stompClient?.connected) {
        return Promise.resolve(stompClient);
    }

    if (stompClient?.active) {
        return waitForConnection(stompClient);
    }

    const token = getAuthToken();

    if (!token) {
        return Promise.reject(
            new Error("JWT token not found. Please login again.")
        );
    }

    const client = new Client({
        brokerURL: WS_URL,

        connectHeaders: {
            Authorization: `Bearer ${token}`,
        },

        reconnectDelay: 5000,

        onConnect: () => {
            console.log("WebSocket connected successfully");

            restoreSubscriptions(client);

            const resolveCurrent = resolveConnection;
            resetConnectionWait();
            resolveCurrent?.(client);
        },

        onStompError: (frame) => {
            console.error(
                "STOMP error:",
                frame.headers["message"],
                frame.body
            );
            onError?.(frame);
        },

        onWebSocketError: (error) => {
            console.error("WebSocket error:", error);
            onError?.(error);
        },

        onWebSocketClose: () => {
            console.warn("WebSocket connection closed");

            for (const entry of subscriptions.values()) {
                entry.subscription = undefined;
            }
        },
    });

    stompClient = client;

    const promise = waitForConnection(client);
    client.activate();

    return promise;
}

function registerSubscription(
    client: Client,
    destination: string,
    callback: (message: IMessage) => void
): StompSubscription {
    if (!client.connected) {
        throw new Error("WebSocket is not connected");
    }

    const id = `managed-sub-${++subscriptionCounter}`;

    const entry: ManagedSubscription = {
        id,
        destination,
        callback,
    };

    subscriptions.set(id, entry);

    entry.subscription = client.subscribe(
        destination,
        callback,
        { id }
    );

    return {
        id,
        unsubscribe: () => {
            const current = subscriptions.get(id);

            if (!current) return;

            current.subscription?.unsubscribe();
            subscriptions.delete(id);
        },
    };
}

export function subscribeToSession(
    client: Client,
    sessionId: number,
    callback: (message: IMessage) => void
): StompSubscription {
    return registerSubscription(
        client,
        `/topic/session/${sessionId}`,
        callback
    );
}

export function subscribeToVideoSession(
    client: Client,
    sessionId: number,
    callback: (message: IMessage) => void
): StompSubscription {
    return registerSubscription(
        client,
        `/topic/session/${sessionId}/video`,
        callback
    );
}

export function sendVideoSignal(
    sessionId: number,
    type: VideoSignalType,
    payload?: unknown
): void {
    if (!stompClient?.connected) {
        console.error(
            "Video signal not sent: WebSocket is disconnected",
            type
        );
        return;
    }

    stompClient.publish({
        destination: "/app/video.signal",
        body: JSON.stringify({
            sessionId,
            type,
            payload: payload ?? null,
        }),
    });
}

export function sendCodeUpdate(
    sessionId: number,
    language: string,
    code: string
): void {
    if (!stompClient?.connected) {
        console.warn("Code update skipped: WebSocket is disconnected");
        return;
    }

    stompClient.publish({
        destination: "/app/code",
        body: JSON.stringify({
            sessionId,
            language,
            code,
        }),
    });
}

export async function disconnectWebSocket(): Promise<void> {
    const client = stompClient;

    stompClient = null;

    for (const entry of subscriptions.values()) {
        entry.subscription?.unsubscribe();
    }

    subscriptions.clear();

    const rejectCurrent = rejectConnection;
    resetConnectionWait();

    rejectCurrent?.(
        new Error("WebSocket connection was disconnected.")
    );

    if (client) {
        await client.deactivate();
    }
}
