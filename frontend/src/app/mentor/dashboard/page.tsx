
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";


import { getAuthToken, logoutUser } from "@/lib/auth";
import {
    getMySessions,
    getStudents,
    createSession,
    startSession,
    endSession,
    deleteSession,
    MentoringSession,
    Student,
    updateSessionSchedule,
} from "@/lib/session";

interface User {
    id: number;
    name: string;
    email: string;
    role: "MENTOR" | "STUDENT";
}

export default function MentorDashboard() {
    const router = useRouter();

    const [user, setUser] = useState<User | null>(null);
    const [sessions, setSessions] = useState<MentoringSession[]>([]);
    const [students, setStudents] = useState<Student[]>([]);

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [startingSession, setStartingSession] = useState<number | null>(null);
    const [endingSession, setEndingSession] = useState<number | null>(null);
    const [deletingSession, setDeletingSession] = useState<number | null>(null);
    const [editingSession, setEditingSession] =
        useState<MentoringSession | null>(null);
    const [editScheduledAt, setEditScheduledAt] = useState("");
    const [editDurationMinutes, setEditDurationMinutes] = useState("30");
    const [updatingSession, setUpdatingSession] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [studentId, setStudentId] = useState("");
    const [scheduledAt, setScheduledAt] = useState("");
    const [durationMinutes, setDurationMinutes] = useState("30");

    const getLocalDateTime = () => {
        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;

        return new Date(now.getTime() - offset)
            .toISOString()
            .slice(0, 16);
    };

    const loadSessions = async () => {
        const data = await getMySessions();
        setSessions(data);
    };

    useEffect(() => {
        const loadDashboard = async () => {
            const token = getAuthToken();
            const storedUser = sessionStorage.getItem("user");

            if (!token || !storedUser) {
                router.replace("/login");
                return;
            }

            try {
                const parsedUser: User = JSON.parse(storedUser);

                if (parsedUser.role !== "MENTOR") {
                    router.replace("/student/dashboard");
                    return;
                }

                setUser(parsedUser);

                const [sessionData, studentData] = await Promise.all([
                    getMySessions(),
                    getStudents(),
                ]);

                setSessions(sessionData);
                setStudents(studentData);

            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load dashboard"
                );
            } finally {
                setLoading(false);
            }
        };

        void loadDashboard();
    }, [router]);

    const handleCreateSession = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (!studentId || !scheduledAt) {
            setError("Please fill all session details.");
            return;
        }

        setSubmitting(true);

        try {
            await createSession({
                studentId: Number(studentId),
                scheduledAt,
                durationMinutes: Number(durationMinutes),
            });

            await loadSessions();

            setStudentId("");
            setScheduledAt("");
            setDurationMinutes("30");

            setSuccess("Session scheduled successfully!");

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to schedule session"
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleStartSession = async (session: MentoringSession) => {
        setError("");
        setSuccess("");

        const scheduledTime = new Date(session.scheduledAt).getTime();
        const currentTime = new Date().getTime();

        const fiveMinutes = 5 * 60 * 1000;

        const allowedStartTime = scheduledTime - fiveMinutes;
        const allowedEndTime = scheduledTime + fiveMinutes;

        if (
            currentTime < allowedStartTime ||
            currentTime > allowedEndTime
        ) {
            setError(
                "Session can only be started within 5 minutes before or after the scheduled time"
            );
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to start this session?"
        );

        if (!confirmed) return;

        setStartingSession(session.id);

        try {
            await startSession(session.sessionCode);

            await loadSessions();

            setSuccess("Session started successfully!");

            router.push(`/session/${session.id}`);

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to start session."
            );
        } finally {
            setStartingSession(null);
        }
    };

    const handleEndSession = async (session: MentoringSession) => {
        const confirmed = window.confirm(
            "Are you sure you want to end this session now?"
        );

        if (!confirmed) return;

        setError("");
        setSuccess("");
        setEndingSession(session.id);

        try {
            await endSession(session.sessionCode);

            await loadSessions();

            setSuccess("Session ended successfully!");

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to end session."
            );
        } finally {
            setEndingSession(null);
        }
    };

    // Delete scheduled session
    const handleDeleteSession = async (session: MentoringSession) => {
        const confirmed = window.confirm(
            `Are you sure you want to delete the session with ${session.studentName}? This action cannot be undone.`
        );

        if (!confirmed) return;

        setError("");
        setSuccess("");
        setDeletingSession(session.id);

        try {
            await deleteSession(session.sessionCode);

            await loadSessions();

            setSuccess("Session deleted successfully!");

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to delete session."
            );
        } finally {
            setDeletingSession(null);
        }
    };

    const handleEditSession = (session: MentoringSession) => {
        const date = new Date(session.scheduledAt);
        const offset = date.getTimezoneOffset() * 60000;

        const localDateTime = new Date(
            date.getTime() - offset
        ).toISOString().slice(0, 16);

        setEditingSession(session);
        setEditScheduledAt(localDateTime);
        setEditDurationMinutes(String(session.durationMinutes));

        setError("");
        setSuccess("");
    };

    const handleUpdateSession = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        if (!editingSession) return;

        if (!editScheduledAt || !editDurationMinutes) {
            setError("Please fill all session details.");
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to update this session schedule?"
        );

        if (!confirmed) return;

        setUpdatingSession(true);
        setError("");
        setSuccess("");

        try {
            await updateSessionSchedule(editingSession.id, {
                scheduledAt: editScheduledAt,
                durationMinutes: Number(editDurationMinutes),
            });

            await loadSessions();

            setEditingSession(null);
            setSuccess("Session updated successfully!");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update session."
            );
        } finally {
            setUpdatingSession(false);
        }
    };

    const handleLogout = () => {
        logoutUser();
        router.replace("/login");
    };

    if (loading) {
        return (
            <main className="min-h-screen bg-gray-100 p-8">
                Loading Mentor Dashboard...
            </main>
        );
    }

    const editSessionModal = editingSession && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
                <h2 className="text-2xl font-bold text-gray-900">
                    Edit Session
                </h2>

                <p className="mt-2 text-gray-600">
                    Student: {editingSession.studentName}
                </p>

                <form onSubmit={handleUpdateSession} className="mt-6 space-y-5">
                    <div>
                        <label className="mb-2 block font-medium text-gray-700">
                            Session Date & Time
                        </label>

                        <input
                            type="datetime-local"
                            value={editScheduledAt}
                            min={getLocalDateTime()}
                            onChange={(e) => setEditScheduledAt(e.target.value)}
                            required
                            className="w-full rounded-lg border p-3 text-gray-900"
                        />
                    </div>

                    <div>
                        <label className="mb-2 block font-medium text-gray-700">
                            Duration
                        </label>

                        <select
                            value={editDurationMinutes}
                            onChange={(e) => setEditDurationMinutes(e.target.value)}
                            className="w-full rounded-lg border p-3 text-gray-900"
                        >
                            <option value="30">30 Minutes</option>
                            <option value="45">45 Minutes</option>
                            <option value="60">60 Minutes</option>
                        </select>
                    </div>

                    <div className="flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={() => setEditingSession(null)}
                            disabled={updatingSession}
                            className="rounded-lg bg-gray-200 px-5 py-2 font-semibold text-gray-700 hover:bg-gray-300"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={updatingSession}
                            className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            {updatingSession ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return (
        <main className="min-h-screen bg-gray-100 p-8">
            {editSessionModal}
            <div className="mx-auto max-w-6xl">

                <header className="flex items-center justify-between rounded-xl bg-white p-6 shadow">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900">
                            Mentor Dashboard
                        </h1>

                        <p className="mt-2 text-gray-600">
                            Welcome, {user?.name}
                        </p>
                    </div>

                    <button
                        onClick={handleLogout}
                        className="rounded-lg bg-red-600 px-5 py-2 text-white hover:bg-red-700"
                    >
                        Logout
                    </button>
                </header>

                <section className="mt-8 rounded-xl bg-white p-6 shadow">
                    <h2 className="mb-6 text-2xl font-bold text-gray-900">
                        Schedule New Session
                    </h2>

                    <form
                        onSubmit={handleCreateSession}
                        className="grid gap-5 md:grid-cols-2"
                    >
                        <div>
                            <label className="mb-2 block font-medium text-gray-700">
                                Select Student
                            </label>

                            <select
                                value={studentId}
                                onChange={(e) => setStudentId(e.target.value)}
                                required
                                className="w-full rounded-lg border p-3 text-gray-900"
                            >
                                <option value="">
                                    Select a student
                                </option>

                                {students.map((student) => (
                                    <option
                                        key={student.id}
                                        value={student.id}
                                    >
                                        {student.name} ({student.email})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-2 block font-medium text-gray-700">
                                Session Date & Time
                            </label>

                            <input
                                type="datetime-local"
                                value={scheduledAt}
                                min={getLocalDateTime()}
                                onChange={(e) => setScheduledAt(e.target.value)}
                                required
                                className="w-full rounded-lg border p-3 text-gray-900"
                            />
                        </div>

                        <div>
                            <label className="mb-2 block font-medium text-gray-700">
                                Duration
                            </label>

                            <select
                                value={durationMinutes}
                                onChange={(e) => setDurationMinutes(e.target.value)}
                                className="w-full rounded-lg border p-3 text-gray-900"
                            >
                                <option value="30">30 Minutes</option>
                                <option value="45">45 Minutes</option>
                                <option value="60">60 Minutes</option>
                            </select>
                        </div>

                        <div className="flex items-end">
                            <button
                                type="submit"
                                disabled={submitting || students.length === 0}
                                className="w-full rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                                {submitting
                                    ? "Scheduling..."
                                    : "Schedule Session"}
                            </button>
                        </div>
                    </form>

                    {students.length === 0 && (
                        <p className="mt-4 text-sm text-gray-500">
                            No registered students available.
                        </p>
                    )}
                </section>

                {success && (
                    <p className="mt-5 rounded-lg bg-green-100 p-3 text-green-700">
                        {success}
                    </p>
                )}

                <section className="mt-8">
                    <h2 className="mb-4 text-2xl font-bold text-gray-900">
                        My Sessions
                    </h2>

                    {sessions.length === 0 && (
                        <div className="rounded-xl bg-white p-8 text-center shadow">
                            <p className="text-gray-600">
                                No sessions found.
                            </p>
                        </div>
                    )}

                    <div className="grid gap-5 md:grid-cols-2">
                        {sessions.map((session) => (
                            <div
                                key={session.id}
                                className="rounded-xl bg-white p-6 shadow"
                            >
                                <h3 className="text-xl font-semibold text-gray-900">
                                    {session.studentName}
                                </h3>

                                <p className="mt-3 text-gray-600">
                                    Date:{" "}
                                    {new Date(
                                        session.scheduledAt
                                    ).toLocaleString()}
                                </p>

                                <p className="mt-2 text-gray-600">
                                    Duration: {session.durationMinutes} minutes
                                </p>

                                <p className="mt-2 text-gray-600">
                                    Session Code: {session.sessionCode}
                                </p>

                                <p className="mt-3 font-semibold text-gray-800">
                                    Status: {session.status}
                                </p>

                                <div className="mt-4 flex flex-wrap gap-3">

                                    {session.status === "SCHEDULED" && (
                                        <>
                                            <button
                                                onClick={() => handleStartSession(session)}
                                                disabled={
                                                    startingSession === session.id ||
                                                    deletingSession === session.id
                                                }
                                                className="rounded-lg bg-green-600 px-5 py-2 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                                            >
                                                {startingSession === session.id
                                                    ? "Starting..."
                                                    : "Start Session"}
                                            </button>

                                            <button
                                                onClick={() => handleEditSession(session)}
                                                disabled={
                                                    updatingSession ||
                                                    startingSession === session.id ||
                                                    deletingSession === session.id
                                                }
                                                className="rounded-lg bg-yellow-500 px-5 py-2 font-semibold text-white hover:bg-yellow-600 disabled:opacity-50"
                                            >
                                                Edit Session
                                            </button>

                                            <button
                                                onClick={() => handleDeleteSession(session)}
                                                disabled={
                                                    deletingSession === session.id ||
                                                    startingSession === session.id
                                                }
                                                className="rounded-lg bg-red-600 px-5 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                            >
                                                {deletingSession === session.id
                                                    ? "Deleting..."
                                                    : "Delete Session"}
                                            </button>
                                        </>
                                    )}

                                    {session.status === "IN_PROGRESS" && (
                                        <>
                                            <Link
                                                href={`/session/${session.id}`}
                                                className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700"
                                            >
                                                Open Workspace
                                            </Link>

                                            <button
                                                onClick={() => handleEndSession(session)}
                                                disabled={endingSession === session.id}
                                                className="rounded-lg bg-red-600 px-5 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                            >
                                                {endingSession === session.id
                                                    ? "Ending..."
                                                    : "End Session"}
                                            </button>
                                        </>
                                    )}

                                    {(session.status === "COMPLETED" ||
                                        session.status === "CANCELLED") && (
                                        <Link
                                            href={`/session/${session.id}`}
                                            className="rounded-lg bg-gray-600 px-5 py-2 font-semibold text-white hover:bg-gray-700"
                                        >
                                            View Session
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

            </div>

            {/* Error Popup Modal */}
            {error && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="error-popup-title"
                        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
                    >
                        <div className="flex items-start gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100">
                                <span className="text-2xl font-bold text-red-600">
                                    !
                                </span>
                            </div>

                            <div className="flex-1">
                                <h2
                                    id="error-popup-title"
                                    className="text-xl font-bold text-gray-900"
                                >
                                    Unable to Complete Request
                                </h2>

                                <p className="mt-3 break-words text-sm leading-6 text-gray-600">
                                    {(() => {
                                        try {
                                            const parsed = JSON.parse(error);
                                            return parsed.message || error;
                                        } catch {
                                            return error;
                                        }
                                    })()}
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setError("")}
                                className="rounded-lg bg-red-600 px-6 py-2 font-semibold text-white hover:bg-red-700"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
