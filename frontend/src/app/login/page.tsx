
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loginUser } from "@/lib/auth";

export default function LoginPage() {
    const router = useRouter();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const response = await loginUser({ email, password });

            console.log("Login successful:", {
                id: response.id,
                name: response.name,
                role: response.role,
                tokenStored: !!sessionStorage.getItem("authToken"),
            });

            if (response.role === "ADMIN") {
                router.push("/admin/dashboard");
            } else if (response.role === "MENTOR") {
                router.push("/mentor/dashboard");
            } else if (response.role === "STUDENT") {
                router.push("/student/dashboard");
            } else {
                setError("Invalid user role");
            }
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Login failed"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
            <form
                onSubmit={handleLogin}
                className="w-full max-w-md space-y-5 rounded-xl bg-white p-8 shadow-lg"
            >
                <div className="text-center">
                    <h1 className="text-3xl font-bold text-gray-900">
                        Welcome Back
                    </h1>

                    <p className="mt-2 text-gray-500">
                        Login to your Mentor Platform account
                    </p>
                </div>

                {error && (
                    <p className="rounded bg-red-100 p-3 text-sm text-red-700">
                        {error}
                    </p>
                )}

                <input
                    type="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full rounded-lg border p-3 text-gray-900"
                />

                <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border p-3 text-gray-900"
                />

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                    {loading ? "Logging in..." : "Login"}
                </button>

                <p className="text-center text-sm text-gray-600">
                    Don't have an account?{" "}
                    <Link
                        href="/register"
                        className="font-semibold text-blue-600"
                    >
                        Register
                    </Link>
                </p>
            </form>
        </main>
    );
}
