
"use client";

import Editor from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";

import { getAuthToken, getCollaborationToken } from "@/lib/auth";

interface CodeEditorProps {
    sessionId: number;
    readOnly?: boolean;
    collaborationToken?: string | null;
}

type EditorLanguage = "javascript" | "python";

interface Collaborator {
    name: string;
    color: string;
}

interface ExecutionResult {
    stdout: string;
    stderr: string;
    compileOutput: string;
    exitCode: number | null;
    signal: string | null;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const COLLAB_URL =
    process.env.NEXT_PUBLIC_COLLAB_URL || "ws://localhost:1234";

const COLORS = [
    "#E06C75",
    "#61AFEF",
    "#98C379",
    "#C678DD",
    "#E5C07B",
    "#56B6C2",
];

export default function CodeEditor({
                                       sessionId,
                                       readOnly = false,
                                       collaborationToken,
                                   }: CodeEditorProps) {
    const [language, setLanguage] = useState<EditorLanguage>("javascript");
    const [connectionStatus, setConnectionStatus] = useState("Connecting...");
    const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
    const [stdin, setStdin] = useState("");
    const [output, setOutput] = useState<ExecutionResult | null>(null);
    const [runError, setRunError] = useState("");
    const [isRunning, setIsRunning] = useState(false);

    const editorRef =
        useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
    const providerRef = useRef<HocuspocusProvider | null>(null);
    const ydocRef = useRef<Y.Doc | null>(null);
    const yTextRef = useRef<Y.Text | null>(null);
    const bindingRef = useRef<{ destroy: () => void } | null>(null);
    const languageMapRef = useRef<Y.Map<string> | null>(null);

    const attachBinding = useCallback(async () => {
        const editor = editorRef.current;
        const provider = providerRef.current;
        const yText = yTextRef.current;

        if (!editor || !provider || !yText || bindingRef.current) return;

        const model = editor.getModel();
        if (!model || !provider.awareness) return;

        try {
            const { MonacoBinding } = await import("y-monaco");

            if (
                editorRef.current !== editor ||
                providerRef.current !== provider ||
                bindingRef.current
            ) return;

            bindingRef.current = new MonacoBinding(
                yText,
                model,
                new Set([editor]),
                provider.awareness
            );
        } catch (error) {
            console.error("Monaco Yjs binding failed:", error);
        }
    }, []);

    const handleEditorMount = useCallback(
        (editor: MonacoEditor.IStandaloneCodeEditor) => {
            editorRef.current = editor;
            editor.updateOptions({ readOnly });
            void attachBinding();
        },
        [attachBinding, readOnly]
    );

    useEffect(() => {
        let disposed = false;

        const ydoc = new Y.Doc();
        ydocRef.current = ydoc;

        const yText = ydoc.getText("monaco");
        const languageMap = ydoc.getMap<string>("metadata");

        yTextRef.current = yText;
        languageMapRef.current = languageMap;

        const storedUser = (() => {
            try {
                return JSON.parse(sessionStorage.getItem("user") || "{}");
            } catch {
                return {};
            }
        })();

        const userName =
            typeof storedUser.name === "string"
                ? storedUser.name
                : "Collaborator";

        const userId =
            typeof storedUser.id === "number"
                ? storedUser.id
                : Math.floor(Math.random() * 1000000);

        const color = COLORS[Math.abs(userId) % COLORS.length];

        const provider = new HocuspocusProvider({
            url: COLLAB_URL,
            name: `session-${sessionId}`,
            document: ydoc,

            token: async () =>
                collaborationToken || getCollaborationToken(sessionId),

            onStatus: ({ status }) => {
                if (!disposed) {
                    setConnectionStatus(
                        status === "connected"
                            ? "Connected"
                            : status === "connecting"
                                ? "Connecting..."
                                : "Disconnected"
                    );
                }
            },

            onSynced: () => {
                if (disposed) return;

                setConnectionStatus("Connected");

                if (!languageMap.has("language")) {
                    languageMap.set("language", "javascript");
                }

                const sharedLanguage = languageMap.get("language");

                if (
                    sharedLanguage === "javascript" ||
                    sharedLanguage === "python"
                ) {
                    setLanguage(sharedLanguage);
                }

                void attachBinding();
            },

            onAuthenticationFailed: () => {
                if (!disposed) {
                    setConnectionStatus("Authentication failed");
                }
            },
        });

        providerRef.current = provider;

        provider.awareness?.setLocalStateField("user", {
            name: userName,
            color,
        });

        const handleLanguageChange = () => {
            const sharedLanguage = languageMap.get("language");

            if (
                sharedLanguage === "javascript" ||
                sharedLanguage === "python"
            ) {
                setLanguage(sharedLanguage);
            }
        };

        const handleAwarenessChange = () => {
            const states = Array.from(
                provider.awareness?.getStates().values() || []
            );

            const users = states
                .map((state) => state.user as Collaborator | undefined)
                .filter(
                    (user): user is Collaborator =>
                        !!user &&
                        typeof user.name === "string" &&
                        typeof user.color === "string"
                );

            if (!disposed) {
                setCollaborators(users);
            }
        };

        languageMap.observe(handleLanguageChange);
        provider.awareness?.on("change", handleAwarenessChange);

        handleAwarenessChange();
        void attachBinding();

        return () => {
            disposed = true;

            languageMap.unobserve(handleLanguageChange);
            provider.awareness?.off("change", handleAwarenessChange);

            bindingRef.current?.destroy();
            bindingRef.current = null;

            provider.destroy();
            ydoc.destroy();

            providerRef.current = null;
            ydocRef.current = null;
            yTextRef.current = null;
            languageMapRef.current = null;
            editorRef.current = null;
        };
    }, [sessionId, collaborationToken, attachBinding]);

    useEffect(() => {
        editorRef.current?.updateOptions({ readOnly });
    }, [readOnly]);

    const handleLanguageChange = (newLanguage: EditorLanguage) => {
        if (readOnly) return;

        setLanguage(newLanguage);
        languageMapRef.current?.set("language", newLanguage);

        setOutput(null);
        setRunError("");
    };

    const runCode = async () => {
        if (readOnly || isRunning) return;

        const code = editorRef.current?.getValue() ?? "";

        if (!code.trim()) {
            setRunError("Editor is empty. Add some code before running.");
            setOutput(null);
            return;
        }

        const token = getAuthToken();

        if (!token) {
            setRunError(
                "Your login session has expired. Please sign in again."
            );
            return;
        }

        setIsRunning(true);
        setRunError("");
        setOutput(null);

        try {
            const response = await fetch(
                `${API_BASE_URL}/api/sessions/${sessionId}/execute`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        language,
                        code,
                        stdin,
                    }),
                }
            );

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    typeof result.message === "string"
                        ? result.message
                        : "Code execution failed. Please try again."
                );
            }

            setOutput({
                stdout: result.stdout ?? "",
                stderr: result.stderr ?? "",
                compileOutput: result.compileOutput ?? "",
                exitCode:
                    typeof result.exitCode === "number"
                        ? result.exitCode
                        : null,
                signal: result.signal ?? null,
            });
        } catch (error) {
            setRunError(
                error instanceof Error
                    ? error.message
                    : "Unable to execute code."
            );
        } finally {
            setIsRunning(false);
        }
    };

    const clearOutput = () => {
        setOutput(null);
        setRunError("");
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-[#1e1e1e] text-white">

            {/* Editor Toolbar */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-700 px-4 py-3">

                <div>
                    <h1 className="text-lg font-semibold">
                        Code Editor
                    </h1>

                    <p className="text-xs text-zinc-400">
                        Session ID: {sessionId}
                    </p>

                    <p className="text-xs text-zinc-400">
                        {readOnly ? "Read-only mode" : "Editing enabled"}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">

                    <span
                        className={`text-sm ${
                            connectionStatus === "Connected"
                                ? "text-green-400"
                                : "text-yellow-400"
                        }`}
                    >
                        ● {connectionStatus}
                    </span>

                    <span className="text-sm text-zinc-300">
                        {collaborators.length} online
                    </span>

                    <select
                        value={language}
                        disabled={readOnly}
                        onChange={(event) =>
                            handleLanguageChange(
                                event.target.value as EditorLanguage
                            )
                        }
                        className="rounded border border-zinc-600 bg-zinc-800 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <option value="javascript">JavaScript</option>
                        <option value="python">Python</option>
                    </select>

                    <button
                        type="button"
                        onClick={runCode}
                        disabled={readOnly || isRunning}
                        className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isRunning ? "Running..." : "▶ Run Code"}
                    </button>

                </div>
            </header>

            {/* Collaborators */}
            <div className="flex shrink-0 flex-wrap gap-2 border-b border-zinc-700 px-4 py-2">
                {collaborators.map((user, index) => (
                    <span
                        key={`${user.name}-${index}`}
                        className="rounded-full px-3 py-1 text-xs"
                        style={{
                            backgroundColor: `${user.color}25`,
                            color: user.color,
                            border: `1px solid ${user.color}`,
                        }}
                    >
                        ● {user.name}
                    </span>
                ))}
            </div>

            {/* Monaco Editor */}
            <div className="min-h-[220px] min-w-0 flex-1">
                <Editor
                    height="100%"
                    language={language}
                    theme="vs-dark"
                    onMount={handleEditorMount}
                    options={{
                        minimap: { enabled: false },
                        fontSize: 15,
                        automaticLayout: true,
                        scrollBeyondLastLine: false,
                        wordWrap: "on",
                        readOnly,
                        domReadOnly: readOnly,
                    }}
                />
            </div>

            {/* Bottom Output Window */}
            <section className="flex max-h-[42%] min-h-[190px] shrink-0 flex-col border-t border-zinc-700 bg-[#181818]">

                <div className="flex shrink-0 items-center justify-between border-b border-zinc-700 px-4 py-2">

                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">
                            Output
                        </span>

                        <span className="rounded bg-zinc-700 px-2 py-0.5 text-[10px] uppercase tracking-wide text-zinc-300">
                            {language}
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={clearOutput}
                        className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-700 hover:text-white"
                    >
                        Clear
                    </button>

                </div>

                <div className="grid min-h-0 grid-cols-1 gap-2 overflow-y-auto p-3">

                    {/* Program Input */}
                    <div className="flex min-h-0 flex-col gap-2">

                        <label
                            htmlFor={`stdin-${sessionId}`}
                            className="text-xs text-zinc-400"
                        >
                            Input (stdin) — optional
                        </label>

                        <textarea
                            id={`stdin-${sessionId}`}
                            value={stdin}
                            onChange={(event) =>
                                setStdin(event.target.value)
                            }
                            disabled={readOnly || isRunning}
                            placeholder="Enter program input here..."
                            rows={2}
                            className="max-h-20 min-h-12 resize-y rounded border border-zinc-700 bg-[#202020] p-2 font-mono text-xs text-zinc-200 outline-none focus:border-blue-500 disabled:opacity-50"
                        />

                    </div>

                    {/* Execution Result */}
                    <div
                        aria-live="polite"
                        className="min-h-[70px] whitespace-pre-wrap break-words rounded border border-zinc-800 bg-[#111111] p-3 font-mono text-xs"
                    >

                        {isRunning && (
                            <span className="text-yellow-300">
                                Executing code...
                            </span>
                        )}

                        {!isRunning && runError && (
                            <span className="text-red-400">
                                {runError}
                            </span>
                        )}

                        {!isRunning && output && (
                            <>

                                {output.stdout && (
                                    <pre className="whitespace-pre-wrap text-green-300">
                                        {output.stdout}
                                    </pre>
                                )}

                                {output.compileOutput && (
                                    <pre className="mt-2 whitespace-pre-wrap text-red-300">
                                        {output.compileOutput}
                                    </pre>
                                )}

                                {output.stderr && (
                                    <pre className="mt-2 whitespace-pre-wrap text-red-300">
                                        {output.stderr}
                                    </pre>
                                )}

                                {!output.stdout &&
                                    !output.compileOutput &&
                                    !output.stderr && (
                                        <span className="text-zinc-400">
                                            Program finished with no output.
                                        </span>
                                    )}

                                <div className="mt-2 border-t border-zinc-800 pt-2 text-zinc-500">
                                    Exit code: {output.exitCode ?? "unknown"}
                                    {output.signal
                                        ? ` · Signal: ${output.signal}`
                                        : ""}
                                </div>

                            </>
                        )}

                        {!isRunning && !runError && !output && (
                            <span className="text-zinc-500">
                                Run your code to see the output here.
                            </span>
                        )}

                    </div>

                </div>
            </section>
        </div>
    );
}
