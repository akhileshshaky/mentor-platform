"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authenticatedFetch, logoutUser } from "@/lib/auth";

interface AdminUser {
    id: number;
    name: string;
    email: string;
    role: "ADMIN" | "MENTOR" | "STUDENT";
    createdAt?: string;
}

interface DashboardStats {
    totalMentors: number;
    totalStudents: number;
    totalUsers: number;
}

type UserType = "MENTOR" | "STUDENT";

export default function AdminDashboard() {
    const router = useRouter();

    const [admin, setAdmin] = useState<AdminUser | null>(null);
    const [stats, setStats] = useState<DashboardStats>({
        totalMentors: 0,
        totalStudents: 0,
        totalUsers: 0,
    });

    const [mentors, setMentors] = useState<AdminUser[]>([]);
    const [students, setStudents] = useState<AdminUser[]>([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
    const [editName, setEditName] = useState("");
    const [editEmail, setEditEmail] = useState("");

    const [mentorSearch, setMentorSearch] = useState("");
    const [studentSearch, setStudentSearch] = useState("");

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const readResponse = async (response: Response) => {
        const text = await response.text();

        if (!response.ok) {
            throw new Error(text || `Request failed (${response.status})`);
        }

        if (!text) return null;

        try {
            return JSON.parse(text);
        } catch {
            return text;
        }
    };

    const loadDashboard = useCallback(async () => {
        const [statsResponse, mentorsResponse, studentsResponse] =
            await Promise.all([
                authenticatedFetch("/api/admin/dashboard/stats"),
                authenticatedFetch("/api/admin/mentors"),
                authenticatedFetch("/api/admin/students"),
            ]);

        const [statsData, mentorsData, studentsData] = await Promise.all([
            readResponse(statsResponse),
            readResponse(mentorsResponse),
            readResponse(studentsResponse),
        ]);

        setStats(statsData as DashboardStats);
        setMentors(mentorsData as AdminUser[]);
        setStudents(studentsData as AdminUser[]);
    }, []);

    useEffect(() => {
        const storedUser = sessionStorage.getItem("user");
        const token = sessionStorage.getItem("authToken");

        if (!token || !storedUser) {
            router.replace("/login");
            return;
        }

        try {
            const user = JSON.parse(storedUser) as AdminUser;

            if (user.role !== "ADMIN") {
                router.replace("/login");
                return;
            }

            setAdmin(user);

            void loadDashboard()
                .catch((err: unknown) => {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load dashboard"
                    );
                })
                .finally(() => setLoading(false));
        } catch {
            logoutUser();
            router.replace("/login");
        }
    }, [router, loadDashboard]);

    const handleCreateMentor = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        setMessage("");

        try {
            const response = await authenticatedFetch("/api/admin/mentors", {
                method: "POST",
                body: JSON.stringify({ name, email, password }),
            });

            const result = await readResponse(response);

            setMessage(
                typeof result === "string"
                    ? result
                    : "Mentor created successfully"
            );

            setName("");
            setEmail("");
            setPassword("");

            await loadDashboard();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to create mentor"
            );
        } finally {
            setSaving(false);
        }
    };

    const startEditing = (user: AdminUser) => {
        setEditingUser(user);
        setEditName(user.name);
        setEditEmail(user.email);
        setError("");
        setMessage("");
    };

    const handleUpdateUser = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        if (!editingUser) return;

        setSaving(true);
        setError("");
        setMessage("");

        const endpoint =
            editingUser.role === "MENTOR" ? "mentors" : "students";

        try {
            await readResponse(
                await authenticatedFetch(
                    `/api/admin/${endpoint}/${editingUser.id}`,
                    {
                        method: "PUT",
                        body: JSON.stringify({
                            name: editName,
                            email: editEmail,
                        }),
                    }
                )
            );

            setMessage(`${editingUser.role} updated successfully`);
            setEditingUser(null);
            await loadDashboard();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to update account"
            );
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteUser = async (user: AdminUser) => {
        const confirmed = window.confirm(
            `Delete ${user.role.toLowerCase()} account "${user.name}"? This action cannot be undone.`
        );

        if (!confirmed) return;

        setDeletingId(user.id);
        setError("");
        setMessage("");

        const endpoint =
            user.role === "MENTOR" ? "mentors" : "students";

        try {
            const result = await readResponse(
                await authenticatedFetch(
                    `/api/admin/${endpoint}/${user.id}`,
                    { method: "DELETE" }
                )
            );

            setMessage(
                typeof result === "string"
                    ? result
                    : "Account deleted successfully"
            );

            await loadDashboard();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to delete account"
            );
        } finally {
            setDeletingId(null);
        }
    };

    const handleLogout = () => {
        logoutUser();
        router.replace("/login");
    };

    const filteredMentors = mentors.filter((user) =>
        `${user.name} ${user.email}`
            .toLowerCase()
            .includes(mentorSearch.toLowerCase())
    );

    const filteredStudents = students.filter((user) =>
        `${user.name} ${user.email}`
            .toLowerCase()
            .includes(studentSearch.toLowerCase())
    );

    const renderUserTable = (
        users: AdminUser[],
        role: UserType
    ) => (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Created</th>
                    <th className="p-3">Actions</th>
                </tr>
                </thead>
                <tbody>
                {users.map((user) => (
                    <tr key={user.id} className="border-t">
                        <td className="p-3 font-medium text-gray-900">
                            {user.name}
                        </td>
                        <td className="p-3 text-gray-600">
                            {user.email}
                        </td>
                        <td className="p-3 text-gray-600">
                            {user.createdAt
                                ? new Date(user.createdAt).toLocaleDateString()
                                : "—"}
                        </td>
                        <td className="p-3">
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => startEditing(user)}
                                    className="rounded-lg bg-blue-100 px-3 py-2 font-medium text-blue-700 hover:bg-blue-200"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={() => handleDeleteUser(user)}
                                    disabled={deletingId === user.id}
                                    className="rounded-lg bg-red-100 px-3 py-2 font-medium text-red-700 hover:bg-red-200 disabled:opacity-50"
                                >
                                    {deletingId === user.id
                                        ? "Deleting..."
                                        : "Delete"}
                                </button>
                            </div>
                        </td>
                    </tr>
                ))}
                {users.length === 0 && (
                    <tr>
                        <td
                            colSpan={4}
                            className="p-6 text-center text-gray-500"
                        >
                            No {role.toLowerCase()} accounts found.
                        </td>
                    </tr>
                )}
                </tbody>
            </table>
        </div>
    );

    if (loading || !admin) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-100">
                <p className="text-gray-600">Loading admin dashboard...</p>
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-gray-100">
            <header className="flex flex-wrap items-center justify-between gap-4 bg-white px-6 py-5 shadow-sm">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                        Mentor Platform
                    </h1>
                    <p className="text-sm text-gray-500">
                        Administration Dashboard
                    </p>
                </div>

                <div className="flex items-center gap-4">
                    <span className="font-medium text-gray-700">
                        {admin.name}
                    </span>
                    <button
                        onClick={handleLogout}
                        className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
                    >
                        Logout
                    </button>
                </div>
            </header>

            <div className="mx-auto max-w-7xl space-y-8 px-6 py-8">
                <section>
                    <h2 className="text-2xl font-bold text-gray-900">
                        Welcome, {admin.name}
                    </h2>
                    <p className="mt-1 text-gray-500">
                        Manage institute mentors and student accounts.
                    </p>
                </section>

                {message && (
                    <div className="rounded-lg bg-green-100 p-4 text-green-800">
                        {message}
                    </div>
                )}

                {error && (
                    <div className="rounded-lg bg-red-100 p-4 text-red-800">
                        {error}
                    </div>
                )}

                <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                        {
                            label: "Total Users",
                            value: stats.totalUsers,
                            color: "text-gray-900",
                        },
                        {
                            label: "Total Mentors",
                            value: stats.totalMentors,
                            color: "text-blue-600",
                        },
                        {
                            label: "Total Students",
                            value: stats.totalStudents,
                            color: "text-green-600",
                        },
                    ].map((item) => (
                        <div
                            key={item.label}
                            className="rounded-xl bg-white p-6 shadow-sm"
                        >
                            <p className="text-sm text-gray-500">
                                {item.label}
                            </p>
                            <p className={`mt-2 text-3xl font-bold ${item.color}`}>
                                {item.value}
                            </p>
                        </div>
                    ))}
                </section>

                <section className="rounded-xl bg-white p-6 shadow-sm">
                    <h2 className="text-xl font-bold text-gray-900">
                        Create New Mentor
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                        Add a mentor account to your institute.
                    </p>

                    <form
                        onSubmit={handleCreateMentor}
                        className="mt-5 grid gap-4 md:grid-cols-2"
                    >
                        <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Mentor full name"
                            required
                            className="rounded-lg border p-3 text-gray-900"
                        />
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Mentor email"
                            required
                            className="rounded-lg border p-3 text-gray-900"
                        />
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Temporary password"
                            minLength={8}
                            required
                            className="rounded-lg border p-3 text-gray-900"
                        />
                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            {saving ? "Please wait..." : "Create Mentor"}
                        </button>
                    </form>
                </section>

                <section className="rounded-xl bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-gray-900">
                                Mentor Management
                            </h2>
                            <p className="text-sm text-gray-500">
                                {mentors.length} mentor accounts
                            </p>
                        </div>
                        <input
                            value={mentorSearch}
                            onChange={(e) => setMentorSearch(e.target.value)}
                            placeholder="Search mentors..."
                            className="rounded-lg border p-2 text-gray-900"
                        />
                    </div>
                    <div className="mt-5">
                        {renderUserTable(filteredMentors, "MENTOR")}
                    </div>
                </section>

                <section className="rounded-xl bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-gray-900">
                                Student Management
                            </h2>
                            <p className="text-sm text-gray-500">
                                {students.length} student accounts
                            </p>
                        </div>
                        <input
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                            placeholder="Search students..."
                            className="rounded-lg border p-2 text-gray-900"
                        />
                    </div>
                    <div className="mt-5">
                        {renderUserTable(filteredStudents, "STUDENT")}
                    </div>
                </section>
            </div>

            {editingUser && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                        onSubmit={handleUpdateUser}
                        className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl"
                    >
                        <h2 className="text-xl font-bold text-gray-900">
                            Edit {editingUser.role.toLowerCase()}
                        </h2>

                        <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Full name"
                            required
                            className="w-full rounded-lg border p-3 text-gray-900"
                        />

                        <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            placeholder="Email"
                            required
                            className="w-full rounded-lg border p-3 text-gray-900"
                        />

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setEditingUser(null)}
                                className="rounded-lg border px-4 py-2 text-gray-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
                            >
                                {saving ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
}