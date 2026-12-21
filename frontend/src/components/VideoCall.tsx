
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
    connectWebSocket,
    subscribeToVideoSession,
    sendVideoSignal,
} from "@/lib/websocket";

type UserRole = "MENTOR" | "STUDENT";

interface VideoCallProps {
    sessionId: number;
    role: UserRole;
    email: string;
}

interface VideoSignal {
    sessionId: number;
    type: "JOIN" | "OFFER" | "ANSWER" | "ICE_CANDIDATE" | "HANGUP";
    payload?: {
        sdp?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
    } | null;
    senderEmail: string;
}

const ICE_SERVERS: RTCConfiguration = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
    ],
};

export default function VideoCall({
                                      sessionId,
                                      role,
                                      email,
                                  }: VideoCallProps) {
    const localVideoRef = useRef<HTMLVideoElement>(null);
    const remoteVideoRef = useRef<HTMLVideoElement>(null);

    const peerRef = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const remoteStreamRef = useRef<MediaStream | null>(null);

    const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
    const makingOfferRef = useRef(false);
    const handlingSignalRef = useRef(false);
    const joinRetryRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const disposedRef = useRef(false);
    const mountedRef = useRef(false);
    const callEndedRef = useRef(false);
    const joinedRef = useRef(false);

    const [connected, setConnected] = useState(false);
    const [micEnabled, setMicEnabled] = useState(true);
    const [cameraEnabled, setCameraEnabled] = useState(true);
    const [status, setStatus] = useState("Connecting...");
    const [error, setError] = useState("");

    const stopJoinRetry = useCallback(() => {
        if (joinRetryRef.current) {
            clearInterval(joinRetryRef.current);
            joinRetryRef.current = null;
        }
    }, []);

    const closePeer = useCallback(() => {
        if (peerRef.current) {
            peerRef.current.ontrack = null;
            peerRef.current.onicecandidate = null;
            peerRef.current.onconnectionstatechange = null;
            peerRef.current.close();
            peerRef.current = null;
        }

        remoteStreamRef.current = null;
        pendingCandidatesRef.current = [];
        makingOfferRef.current = false;
        setConnected(false);

        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = null;
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        disposedRef.current = false;
        callEndedRef.current = false;
        joinedRef.current = false;

        let subscription: { unsubscribe: () => void } | null = null;
        let stream: MediaStream | null = null;

        const startVideoCall = async () => {
            try {
                if (!navigator.mediaDevices?.getUserMedia) {
                    throw new Error(
                        "Camera access requires HTTPS or localhost."
                    );
                }

                setError("");
                setStatus("Requesting camera and microphone...");

                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true,
                });

                if (disposedRef.current) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                localStreamRef.current = stream;

                if (localVideoRef.current) {
                    localVideoRef.current.srcObject = stream;
                    void localVideoRef.current.play().catch(() => {});
                }

                const client = await connectWebSocket((err) => {
                    console.error("Video WebSocket error:", err);
                });

                if (disposedRef.current || !client.connected) return;

                const ensurePeer = (): RTCPeerConnection => {
                    if (peerRef.current) return peerRef.current;

                    const peer = new RTCPeerConnection(ICE_SERVERS);

                    stream!.getTracks().forEach((track) => {
                        peer.addTrack(track, stream!);
                    });

                    peer.onicecandidate = (event) => {
                        if (event.candidate && !callEndedRef.current) {
                            sendVideoSignal(sessionId, "ICE_CANDIDATE", {
                                candidate: event.candidate.toJSON(),
                            });
                        }
                    };

                    peer.ontrack = (event) => {
                        let remoteStream = remoteStreamRef.current;

                        if (!remoteStream) {
                            remoteStream = new MediaStream();
                            remoteStreamRef.current = remoteStream;
                        }

                        const incomingStream = event.streams[0];

                        if (incomingStream) {
                            incomingStream.getTracks().forEach((track) => {
                                if (
                                    !remoteStream!.getTracks().some(
                                        (existing) => existing.id === track.id
                                    )
                                ) {
                                    remoteStream!.addTrack(track);
                                }
                            });
                        } else if (
                            !remoteStream.getTracks().some(
                                (existing) => existing.id === event.track.id
                            )
                        ) {
                            remoteStream.addTrack(event.track);
                        }

                        if (remoteVideoRef.current) {
                            remoteVideoRef.current.srcObject = remoteStream;
                            void remoteVideoRef.current.play().catch(() => {});
                        }
                    };

                    peer.onconnectionstatechange = () => {
                        if (peerRef.current !== peer) return;

                        if (peer.connectionState === "connected") {
                            setConnected(true);
                            setStatus("Video call connected");
                        } else if (
                            peer.connectionState === "failed" ||
                            peer.connectionState === "disconnected"
                        ) {
                            setConnected(false);
                            setStatus("Connection interrupted");
                        } else if (peer.connectionState === "connecting") {
                            setStatus("Connecting to participant...");
                        }
                    };

                    peerRef.current = peer;
                    return peer;
                };

                const flushCandidates = async (peer: RTCPeerConnection) => {
                    if (!peer.remoteDescription) return;

                    const candidates = [...pendingCandidatesRef.current];
                    pendingCandidatesRef.current = [];

                    for (const candidate of candidates) {
                        try {
                            await peer.addIceCandidate(
                                new RTCIceCandidate(candidate)
                            );
                        } catch (err) {
                            console.error("Queued ICE candidate error:", err);
                        }
                    }
                };

                const handleSignal = async (message: { body: string }) => {
                    if (handlingSignalRef.current || disposedRef.current) {
                        return;
                    }

                    handlingSignalRef.current = true;

                    try {
                        const signal: VideoSignal = JSON.parse(message.body);

                        if (
                            signal.sessionId !== sessionId ||
                            signal.senderEmail === email ||
                            callEndedRef.current
                        ) {
                            return;
                        }

                        console.log("VIDEO SIGNAL RECEIVED:", signal.type);

                        const peer = ensurePeer();

                        if (signal.type === "JOIN" && role === "MENTOR") {
                            if (
                                makingOfferRef.current ||
                                peer.signalingState !== "stable"
                            ) {
                                console.log(
                                    "Ignoring duplicate JOIN:",
                                    peer.signalingState
                                );
                                return;
                            }

                            makingOfferRef.current = true;

                            try {
                                const offer = await peer.createOffer();
                                await peer.setLocalDescription(offer);

                                sendVideoSignal(sessionId, "OFFER", {
                                    sdp: peer.localDescription,
                                });

                                console.log("MENTOR OFFER SENT");
                                setStatus("Calling student...");
                            } finally {
                                makingOfferRef.current = false;
                            }
                        }

                        if (signal.type === "OFFER" && role === "STUDENT") {
                            const sdp = signal.payload?.sdp;

                            if (!sdp || peer.signalingState !== "stable") {
                                console.warn(
                                    "Ignoring invalid or duplicate OFFER:",
                                    peer.signalingState
                                );
                                return;
                            }

                            stopJoinRetry();

                            await peer.setRemoteDescription(
                                new RTCSessionDescription(sdp)
                            );

                            await flushCandidates(peer);

                            const answer = await peer.createAnswer();
                            await peer.setLocalDescription(answer);

                            sendVideoSignal(sessionId, "ANSWER", {
                                sdp: peer.localDescription,
                            });

                            console.log("STUDENT ANSWER SENT");
                            setStatus("Answer sent. Connecting...");
                        }

                        if (signal.type === "ANSWER" && role === "MENTOR") {
                            const sdp = signal.payload?.sdp;

                            if (
                                !sdp ||
                                peer.signalingState !== "have-local-offer"
                            ) {
                                console.warn(
                                    "Ignoring unexpected ANSWER:",
                                    peer.signalingState
                                );
                                return;
                            }

                            await peer.setRemoteDescription(
                                new RTCSessionDescription(sdp)
                            );

                            await flushCandidates(peer);
                            console.log("MENTOR ANSWER RECEIVED");
                        }

                        if (signal.type === "ICE_CANDIDATE") {
                            const candidate = signal.payload?.candidate;
                            if (!candidate) return;

                            if (peer.remoteDescription) {
                                await peer.addIceCandidate(
                                    new RTCIceCandidate(candidate)
                                );
                            } else {
                                pendingCandidatesRef.current.push(candidate);
                            }
                        }

                        if (signal.type === "HANGUP") {
                            stopJoinRetry();
                            callEndedRef.current = true;
                            closePeer();

                            localStreamRef.current?.getTracks().forEach((track) => {
                                track.stop();
                            });

                            localStreamRef.current = null;

                            if (localVideoRef.current) {
                                localVideoRef.current.srcObject = null;
                            }

                            setStatus("Participant ended the call");
                        }
                    } catch (err) {
                        console.error("Video signaling error:", err);

                        if (mountedRef.current) {
                            setError(
                                err instanceof Error
                                    ? err.message
                                    : "Video signaling failed."
                            );
                        }
                    } finally {
                        handlingSignalRef.current = false;
                    }
                };

                subscription = subscribeToVideoSession(
                    client,
                    sessionId,
                    handleSignal
                );

                if (disposedRef.current) {
                    subscription.unsubscribe();
                    return;
                }

                setStatus("Waiting for the other participant...");

                if (!joinedRef.current) {
                    joinedRef.current = true;
                    sendVideoSignal(sessionId, "JOIN");
                }

                if (role === "STUDENT") {
                    joinRetryRef.current = setInterval(() => {
                        if (
                            disposedRef.current ||
                            callEndedRef.current ||
                            peerRef.current?.remoteDescription
                        ) {
                            stopJoinRetry();
                            return;
                        }

                        if (client.connected) {
                            console.log("STUDENT JOIN RETRY");
                            sendVideoSignal(sessionId, "JOIN");
                        }
                    }, 3000);
                }
            } catch (err) {
                console.error("Video call initialization failed:", err);

                if (mountedRef.current) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to start video call."
                    );
                    setStatus("Video call unavailable");
                }
            }
        };

        void startVideoCall();

        return () => {
            disposedRef.current = true;
            mountedRef.current = false;

            stopJoinRetry();
            subscription?.unsubscribe();
            closePeer();

            localStreamRef.current?.getTracks().forEach((track) => {
                track.stop();
            });

            localStreamRef.current = null;
        };
    }, [
        sessionId,
        role,
        email,
        closePeer,
        stopJoinRetry,
    ]);

    const toggleMicrophone = () => {
        const stream = localStreamRef.current;
        if (!stream) return;

        const nextState = !micEnabled;

        stream.getAudioTracks().forEach((track) => {
            track.enabled = nextState;
        });

        setMicEnabled(nextState);
    };

    const toggleCamera = () => {
        const stream = localStreamRef.current;
        if (!stream) return;

        const nextState = !cameraEnabled;

        stream.getVideoTracks().forEach((track) => {
            track.enabled = nextState;
        });

        setCameraEnabled(nextState);
    };

    const hangUp = () => {
        if (callEndedRef.current) return;

        callEndedRef.current = true;
        sendVideoSignal(sessionId, "HANGUP");

        stopJoinRetry();
        closePeer();

        localStreamRef.current?.getTracks().forEach((track) => {
            track.stop();
        });

        localStreamRef.current = null;

        if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
        }

        setStatus("Call ended");
    };

    return (
        <div className="flex h-full min-h-0 flex-col gap-2 rounded-xl border border-gray-700 bg-gray-900 p-3">
            <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Video Call</span>

                <span className="text-xs text-gray-400">
                    {connected ? "Connected" : status}
                </span>
            </div>

            {error && (
                <p className="rounded bg-red-500/10 p-2 text-xs text-red-400">
                    {error}
                </p>
            )}

            <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
                <div className="relative min-h-[110px] overflow-hidden rounded-lg bg-black">
                    <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                    />

                    <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs">
                        You ({role})
                    </span>
                </div>

                <div className="relative min-h-[110px] overflow-hidden rounded-lg bg-black">
                    <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        className="h-full w-full object-cover"
                    />

                    <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs">
                        Other participant
                    </span>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    onClick={toggleMicrophone}
                    disabled={!localStreamRef.current}
                    className="rounded-lg bg-gray-700 px-3 py-2 text-xs hover:bg-gray-600 disabled:opacity-50"
                >
                    {micEnabled ? "Mute Mic" : "Unmute Mic"}
                </button>

                <button
                    type="button"
                    onClick={toggleCamera}
                    disabled={!localStreamRef.current}
                    className="rounded-lg bg-gray-700 px-3 py-2 text-xs hover:bg-gray-600 disabled:opacity-50"
                >
                    {cameraEnabled ? "Camera Off" : "Camera On"}
                </button>

                <button
                    type="button"
                    onClick={hangUp}
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold hover:bg-red-700"
                >
                    End Call
                </button>
            </div>
        </div>
    );
}
