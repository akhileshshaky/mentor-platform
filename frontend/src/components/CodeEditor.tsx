
"use client";

import Editor from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";

import { getCollaborationToken } from "@/lib/auth";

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
    const [language, setLanguage] =
        useState<EditorLanguage>("javascript");

    const [connectionStatus, setConnectionStatus] =
        useState("Connecting...");

    const [collaborators, setCollaborators] =
        useState<Collaborator[]>([]);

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

        if (!editor || !provider || !yText) return;
        if (bindingRef.current) return;

        const model = editor.getModel();

        if (!model || !provider.awareness) return;

        try {
            const { MonacoBinding } = await import("y-monaco");

            if (
                !editorRef.current ||
                editorRef.current !== editor ||
                !providerRef.current ||
                providerRef.current !== provider ||
                bindingRef.current
            ) {
                return;
            }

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
            attachBinding();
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
                return JSON.parse(
                    sessionStorage.getItem("user") || "{}"
                );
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

            token: async () => {
                return (
                    collaborationToken ||
                    getCollaborationToken(sessionId)
                );
            },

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

                setLanguage(
                    languageMap.get("language") as EditorLanguage
                );

                attachBinding();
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
        attachBinding();

        return () => {
            disposed = true;

            languageMap.unobserve(handleLanguageChange);

            provider.awareness?.off(
                "change",
                handleAwarenessChange
            );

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

    const handleLanguageChange = (
        newLanguage: EditorLanguage
    ) => {
        if (readOnly) return;

        setLanguage(newLanguage);

        languageMapRef.current?.set(
            "language",
            newLanguage
        );
    };

    return (
        <div className="flex h-screen flex-col bg-[#1e1e1e] text-white">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700 px-5 py-3">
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

                <div className="flex flex-wrap items-center gap-4">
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
                        className="rounded border border-zinc-600 bg-zinc-800 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <option value="javascript">
                            JavaScript
                        </option>

                        <option value="python">
                            Python
                        </option>
                    </select>
                </div>
            </header>

            <div className="flex flex-wrap gap-2 border-b border-zinc-700 px-5 py-2">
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

            <div className="min-h-0 flex-1">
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
        </div>
    );
}
