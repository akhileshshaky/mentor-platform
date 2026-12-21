
"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import VideoCall from "@/components/VideoCall";

import {
    authenticatedFetch,
    getAuthToken,
} from "@/lib/auth";

import type { MentoringSession } from "@/lib/session";

import CodeEditor from "@/components/CodeEditor";
import ChatPanel from "@/components/ChatPanel";

type UserRole = "MENTOR" | "STUDENT";

type SessionViewState =
    | "SCHEDULED"
    | "IN_PROGRESS"
    | "EXPIRED"
    | "COMPLETED"
    | "CANCELLED";

export default function SessionWorkspace() {
    const params = useParams();
    const router = useRouter();

    const sessionId = Number(params.sessionId);

    const [session, setSession] =
        useState<MentoringSession | null>(null);

    const [role, setRole] = useState<UserRole | null>(null);
    const [userEmail, setUserEmail] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [requestingEdit, setRequestingEdit] = useState(false);
    const [editError, setEditError] = useState("");

    const [collaborationToken, setCollaborationToken] =
        useState<string | null>(null);

    const [now, setNow] = useState(Date.now());

    // Session expiry timer.
    useEffect(() => {
        const timer = window.setInterval(() => {
            setNow(Date.now());
        }, 1000);

        return () => window.clearInterval(timer);
    }, []);

    // Verify user and session.
    useEffect(() => {
        let active = true;

        const verifySession = async () => {
            const token = getAuthToken();

            if (
                !token ||
                !Number.isInteger(sessionId) ||
                sessionId <= 0
            ) {
                router.replace("/login");
                return;
            }

            try {
                const storedUser = sessionStorage.getItem("user");

                if (!storedUser) {
                    router.replace("/login");
                    return;
                }

                const user = JSON.parse(storedUser);

                if (
                    user.role !== "MENTOR" &&
                    user.role !== "STUDENT"
                ) {
                    router.replace("/login");
                    return;
                }

                if (!active) return;

                setRole(user.role);
                setUserEmail(user.email ?? "");

                const response = await fetch(
                    `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/sessions/${sessionId}`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        "Unable to access this session."
                    );
                }

                const data: MentoringSession =
                    await response.json();

                if (active) {
                    setSession(data);
                }

            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Session verification failed."
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        void verifySession();

        return () => {
            active = false;
        };
    }, [sessionId, router]);

    // Temporary editing permission for completed sessions.
    const requestTemporaryEditAccess = async () => {
        const confirmed = window.confirm(
            "This session is completed. Do you want to enable editing?"
        );

        if (!confirmed) return;

        setRequestingEdit(true);
        setEditError("");

        try {
            const response = await authenticatedFetch(
                `/api/sessions/${sessionId}/completed-edit-token`,
                {
                    method: "POST",
                }
            );

            if (!response.ok) {
                const message = await response.text();

                throw new Error(
                    message ||
                    "Unable to obtain temporary edit access."
                );
            }

            const result: {
                token: string;
                tokenType: string;
            } = await response.json();

            if (!result.token) {
                throw new Error(
                    "Temporary collaboration token was not returned."
                );
            }

            setCollaborationToken(result.token);

        } catch (err) {
            setEditError(
                err instanceof Error
                    ? err.message
                    : "Temporary edit access request failed."
            );
        } finally {
            setRequestingEdit(false);
        }
    };

    // Loading.
    if (loading) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-gray-950 text-white">
                Verifying session access...
            </main>
        );
    }

    // Error.
    if (error || !session || !role) {
        return (
            <main className="min-h-screen bg-gray-950 p-8 text-white">
                <h2 className="text-xl font-bold">
                    Session unavailable
                </h2>

                <p className="mt-2 text-red-400">
                    {error ||
                        "Session details could not be loaded."}
                </p>

                <button
                    onClick={() => router.back()}
                    className="mt-5 rounded-lg bg-blue-600 px-4 py-2"
                >
                    Go Back
                </button>
            </main>
        );
    }

    // Session timing.
    const startTime = new Date(
        session.scheduledAt
    ).getTime();

    const expiryTime =
        startTime + 24 * 60 * 60 * 1000;

    let viewState: SessionViewState = session.status;

    if (session.status === "IN_PROGRESS") {
        viewState =
            now >= expiryTime ? "EXPIRED" : "IN_PROGRESS";
    }

    const messages: Record<SessionViewState, string> = {
        SCHEDULED: "Your session has not started yet.",
        IN_PROGRESS: "Your collaborative session is active.",
        EXPIRED: "Session expired. The workspace is locked.",
        COMPLETED: "Session completed. The workspace is read-only.",
        CANCELLED: "This session has been cancelled.",
    };

    const mentorTemporaryEdit =
        role === "MENTOR" &&
        viewState === "COMPLETED" &&
        collaborationToken !== null;

    const editorReadOnly =
        viewState === "COMPLETED"
            ? !mentorTemporaryEdit
            : false;

    const isActive = viewState === "IN_PROGRESS";

    return (
        <main
            className={
                isActive
                    ? "flex h-dvh flex-col overflow-hidden bg-gray-950 text-white"
                    : "min-h-screen bg-gray-950 text-white"
            }
        >

            {/* COMPACT HEADER */}

            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-800 bg-gray-900 px-5 py-2.5">

                <div>
                    <h1 className="text-lg font-bold">
                        Mentoring Workspace
                    </h1>

                    <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-400">
                        <span>Session #{sessionId}</span>
                        <span className="text-gray-600">|</span>
                        <span>{role}</span>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <span
                        className={`h-2 w-2 rounded-full ${
                            isActive
                                ? "bg-green-400"
                                : "bg-gray-500"
                        }`}
                    />

                    <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            isActive
                                ? "bg-green-500/10 text-green-400"
                                : "bg-gray-700 text-gray-300"
                        }`}
                    >
                        {isActive
                            ? "LIVE SESSION"
                            : viewState.replace("_", " ")}
                    </span>
                </div>

            </header>

            {/* ACTIVE WORKSPACE */}

            {isActive && (
                <section className="min-h-0 flex-1 overflow-y-auto p-3 lg:overflow-hidden">

                    <div className="grid min-h-full grid-cols-1 gap-3 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,2fr)_minmax(320px,0.95fr)]">

                        {/* CODE EDITOR */}

                        <div className="flex min-h-[480px] min-w-0 flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900 lg:min-h-0">

                            <div className="shrink-0 border-b border-gray-700 px-4 py-2">
                                <h2 className="text-lg font-semibold">
                                    Code Editor
                                </h2>

                                <p className="text-xs text-gray-400">
                                    Collaborative Monaco Editor
                                </p>
                            </div>

                            <div className="min-h-0 flex-1 overflow-hidden">
                                <CodeEditor
                                    sessionId={sessionId}
                                    readOnly={false}
                                    collaborationToken={null}
                                />
                            </div>

                        </div>


                        {/* RIGHT COLUMN - VIDEO + CHAT */}

                        <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-hidden">

                            {/* VIDEO PANEL */}
                            <div className="h-[260px] shrink-0 overflow-hidden">
                                <VideoCall
                                    sessionId={sessionId}
                                    role={role}
                                    email={userEmail}
                                />
                            </div>

                            {/* CHAT PANEL */}

                            <div className="h-[360px] min-h-0 min-w-0 lg:h-auto lg:flex-1">

                                <ChatPanel sessionId={sessionId} />

                            </div>

                        </div>


                    </div>

                </section>
            )}

            {/* COMPLETED SESSION */}

            {viewState === "COMPLETED" && (
                <section className="mx-auto w-full max-w-[1800px] p-4">

                    <div className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">

                        <div className="border-b border-gray-700 p-4">
                            <h2 className="text-lg font-semibold">
                                Code Editor
                            </h2>
                            <p className="text-sm text-gray-400">
                                Completed session workspace
                            </p>
                        </div>

                        <CodeEditor
                            sessionId={sessionId}
                            readOnly={editorReadOnly}
                            collaborationToken={
                                mentorTemporaryEdit
                                    ? collaborationToken
                                    : null
                            }
                        />

                    </div>

                    {role === "MENTOR" &&
                        !mentorTemporaryEdit && (
                            <div className="mt-4">

                                <button
                                    onClick={requestTemporaryEditAccess}
                                    disabled={requestingEdit}
                                    className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {requestingEdit
                                        ? "Requesting access..."
                                        : "Enable Edit"}
                                </button>

                                {editError && (
                                    <p className="mt-2 text-sm text-red-400">
                                        {editError}
                                    </p>
                                )}

                            </div>
                        )}

                </section>
            )}

            {/* OTHER SESSION STATES */}

            {viewState !== "IN_PROGRESS" &&
                viewState !== "COMPLETED" && (

                    <section className="mx-auto mt-12 max-w-xl rounded-xl border border-gray-700 bg-gray-900 p-8 text-center">

                        <h2 className="text-xl font-semibold">
                            {viewState === "SCHEDULED" &&
                                "Session not started"}

                            {viewState === "EXPIRED" &&
                                "Session expired"}

                            {viewState === "CANCELLED" &&
                                "Session cancelled"}
                        </h2>

                        <p className="mt-3 text-gray-400">
                            {messages[viewState]}
                        </p>

                    </section>
                )}

        </main>
    );
}
