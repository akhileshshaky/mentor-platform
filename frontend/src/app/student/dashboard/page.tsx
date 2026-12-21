
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { getAuthToken, logoutUser } from "@/lib/auth";
import { getMySessions, MentoringSession } from "@/lib/session";

interface User {
    id: number;
    name: string;
    email: string;
    role: "MENTOR" | "STUDENT";
}

export default function StudentDashboard() {
    const router = useRouter();

    const [user, setUser] = useState<User | null>(null);
    const [sessions, setSessions] = useState<MentoringSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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

                if (parsedUser.role !== "STUDENT") {
                    router.replace("/mentor/dashboard");
                    return;
                }

                setUser(parsedUser);

                const sessionData = await getMySessions();
                setSessions(sessionData);

            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load Student Dashboard"
                );
            } finally {
                setLoading(false);
            }
        };

        void loadDashboard();
    }, [router]);

    const handleLogout = () => {
        logoutUser();
        router.replace("/login");
    };

    if (loading) {
        return (
            <main className="min-h-screen bg-gray-100 p-8">
                Loading Student Dashboard...
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-gray-100 p-8">
            <div className="mx-auto max-w-6xl">

                <header className="flex items-center justify-between rounded-xl bg-white p-6 shadow">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900">
                            Student Dashboard
                        </h1>

                        <p className="mt-2 text-gray-600">
                            Welcome, {user?.name}
                        </p>

                        <p className="mt-1 text-sm text-gray-500">
                            {user?.email}
                        </p>
                    </div>

                    <button
                        onClick={handleLogout}
                        className="rounded-lg bg-red-600 px-5 py-2 text-white hover:bg-red-700"
                    >
                        Logout
                    </button>
                </header>

                <section className="mt-8">
                    <h2 className="mb-4 text-2xl font-bold text-gray-900">
                        My Sessions
                    </h2>

                    {error && (
                        <p className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">
                            {error}
                        </p>
                    )}

                    {sessions.length === 0 && !error && (
                        <div className="rounded-xl bg-white p-8 text-center shadow">
                            <p className="text-gray-600">
                                No assigned sessions found.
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
                                    {session.mentorName}
                                </h3>

                                <p className="mt-3 text-gray-600">
                                    Mentor
                                </p>

                                <p className="mt-2 text-gray-600">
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

                                <Link
                                    href={`/session/${session.id}`}
                                    className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700"
                                >
                                    Open Workspace
                                </Link>
                            </div>
                        ))}
                    </div>
                </section>

            </div>
        </main>
    );
}
