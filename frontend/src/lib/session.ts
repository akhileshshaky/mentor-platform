
import { authenticatedFetch } from "@/lib/auth";

export type SessionStatus =
    | "SCHEDULED"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED";

export interface MentoringSession {
    id: number;
    sessionCode: string;
    mentorName: string;
    studentName: string;
    scheduledAt: string;
    durationMinutes: number;
    status: SessionStatus;
}

export interface CreateSessionRequest {
    studentId: number;
    scheduledAt: string;
    durationMinutes: number;
}

export interface UpdateSessionScheduleRequest {
    scheduledAt: string;
    durationMinutes: number;
}

export async function getMySessions(): Promise<MentoringSession[]> {
    const response = await authenticatedFetch("/api/sessions");

    if (!response.ok) {
        throw new Error(await response.text());
    }

    return response.json();
}

export async function createSession(
    data: CreateSessionRequest
): Promise<MentoringSession> {
    const response = await authenticatedFetch("/api/sessions", {
        method: "POST",
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        throw new Error(await response.text());
    }

    return response.json();
}

export async function updateSessionSchedule(
    sessionId: number,
    data: UpdateSessionScheduleRequest
): Promise<MentoringSession> {
    const response = await authenticatedFetch(
        `/api/sessions/${sessionId}/schedule`,
        {
            method: "PUT",
            body: JSON.stringify(data),
        }
    );

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Unable to update session");
    }

    return response.json();
}

export async function startSession(sessionCode: string): Promise<string> {
    const response = await authenticatedFetch(
        `/api/sessions/${sessionCode}/start`,
        { method: "PATCH" }
    );

    if (!response.ok) {
        throw new Error(await response.text());
    }

    return response.text();
}

export async function endSession(sessionCode: string): Promise<string> {
    const response = await authenticatedFetch(
        `/api/sessions/${sessionCode}/end`,
        { method: "PATCH" }
    );

    if (!response.ok) {
        throw new Error(await response.text());
    }

    return response.text();
}

export async function deleteSession(sessionCode: string): Promise<void> {
    const response = await authenticatedFetch(
        `/api/sessions/${sessionCode}`,
        {
            method: "DELETE",
        }
    );

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Unable to delete session");
    }
}

export interface Student {
    id: number;
    name: string;
    email: string;
}

export async function getStudents(): Promise<Student[]> {
    const response = await authenticatedFetch("/api/mentor/students");

    if (!response.ok) {
        throw new Error("Unable to fetch students");
    }

    return response.json();
}
