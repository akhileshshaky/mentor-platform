
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export interface RegisterRequest {
    name: string;
    email: string;
    password: string;
}

export interface LoginRequest {
    email: string;
    password: string;
}

export interface AuthResponse {
    id: number;
    name: string;
    email: string;
    role: "ADMIN" | "MENTOR" | "STUDENT";
    token: string;
}

export async function registerUser(data: RegisterRequest) {
    const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
    });

    const result = await response.text();

    if (!response.ok) {
        throw new Error(result || "Registration failed");
    }

    return result;
}

export async function loginUser(
    data: LoginRequest
): Promise<AuthResponse> {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || "Login failed");
    }

    if (result.token) {
        sessionStorage.setItem("authToken", result.token);

        sessionStorage.setItem(
            "user",
            JSON.stringify({
                id: result.id,
                name: result.name,
                email: result.email,
                role: result.role,
            })
        );
    }

    return result as AuthResponse;
}

export function getAuthToken(): string | null {
    if (typeof window === "undefined") return null;

    return sessionStorage.getItem("authToken");
}

export function logoutUser(): void {
    if (typeof window === "undefined") return;

    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem("user");
}

export async function authenticatedFetch(
    endpoint: string,
    options: RequestInit = {}
): Promise<Response> {
    const token = getAuthToken();

    return fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: {
            ...options.headers,
            Authorization: `Bearer ${token ?? ""}`,
            "Content-Type": "application/json",
        },
    });
}

export interface CollaborationTokenResponse {
    token: string;
    tokenType: string;
}

export async function getCollaborationToken(
    sessionId: number
): Promise<string> {
    const response = await authenticatedFetch(
        `/api/sessions/${sessionId}/collaboration-token`,
        {
            method: "POST",
        }
    );

    if (!response.ok) {
        const message = await response.text();
        throw new Error(
            message || "Failed to obtain collaboration token"
        );
    }

    const result =
        (await response.json()) as CollaborationTokenResponse;

    if (!result.token) {
        throw new Error("Collaboration token was not returned");
    }

    return result.token;
}
