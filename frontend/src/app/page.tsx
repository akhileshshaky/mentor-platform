
import Link from "next/link";

export default function Home() {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center bg-gray-950 px-6 text-white">

            <div className="max-w-2xl text-center">

                <h1 className="text-4xl font-bold md:text-6xl">
                    Labmentix
                    <span className="text-blue-500">
                        {" "}Mentor Platform
                    </span>
                </h1>

                <p className="mt-6 text-lg text-gray-400">
                    A real-time learning and collaboration workspace
                    for mentors and students.
                </p>

                <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">

                    <Link
                        href="/login"
                        className="rounded-lg bg-blue-600 px-8 py-3 font-semibold hover:bg-blue-700"
                    >
                        Login
                    </Link>

                    <Link
                        href="/register"
                        className="rounded-lg border border-gray-600 px-8 py-3 font-semibold hover:bg-gray-800"
                    >
                        Get Started
                    </Link>

                </div>

                <p className="mt-12 text-sm text-gray-500">
                    Learn • Collaborate • Grow
                </p>

            </div>

        </main>
    );
}
