
require("dotenv").config();

const { Server } = require("@hocuspocus/server");
const { Database } = require("@hocuspocus/extension-database");
const { Pool } = require("pg");

const SPRING_BOOT_URL =
    process.env.SPRING_BOOT_URL || "http://localhost:8080";

const COLLAB_SERVICE_SECRET =
    process.env.COLLAB_SERVICE_SECRET;

if (!COLLAB_SERVICE_SECRET) {
    throw new Error("COLLAB_SERVICE_SECRET is missing");
}

const requiredDatabaseVariables = [
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
];

for (const variable of requiredDatabaseVariables) {
    if (!process.env[variable]) {
        throw new Error(`${variable} is missing from .env`);
    }
}

// PostgreSQL connection pool.
const pool = new Pool({
    host: process.env.DB_HOST || "localhost",
    port: Number.parseInt(process.env.DB_PORT || "5432", 10),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error:", error);
});

// Accept only valid session document names.
function getSessionId(documentName) {
    const match = /^session-(\d+)$/.exec(documentName);

    if (!match) {
        throw new Error("Invalid collaboration document name");
    }

    const sessionId = Number(match[1]);

    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
        throw new Error("Invalid session ID");
    }

    return sessionId;
}

// Spring Boot authorization.
async function validateCollaboration(sessionId, token) {
    try {
        const response = await fetch(
            `${SPRING_BOOT_URL}/api/internal/collaboration/sessions/${sessionId}/validate`,
            {
                method: "POST",
                headers: {
                    "X-Service-Secret": COLLAB_SERVICE_SECRET,
                    "X-Collaboration-Token": token,
                },
            }
        );

        if (!response.ok) {
            return null;
        }

        const result = await response.json();

        if (
            result.authorized !== true ||
            Number(result.sessionId) !== sessionId ||
            !result.email ||
            typeof result.canEdit !== "boolean"
        ) {
            return null;
        }

        return result;
    } catch (error) {
        console.error("Collaboration validation failed:", error);
        return null;
    }
}

// Hocuspocus document persistence.
const databaseExtension = new Database({
    // Load saved Yjs document from PostgreSQL.
    fetch: async ({ documentName }) => {
        const sessionId = getSessionId(documentName);

        const result = await pool.query(
            `SELECT document_state
             FROM collaboration_documents
             WHERE session_id = $1`,
            [sessionId]
        );

        if (result.rows.length === 0) {
            console.log(`No saved document for session ${sessionId}`);
            return null;
        }

        console.log(`Document loaded for session ${sessionId}`);

        // Return the original Yjs binary state.
        return result.rows[0].document_state;
    },

    // Save updated Yjs document to PostgreSQL.
    store: async ({ documentName, state }) => {
        const sessionId = getSessionId(documentName);

        const documentState = Buffer.from(state);

        await pool.query(
            `INSERT INTO collaboration_documents
                (session_id, document_state, updated_at)
             VALUES ($1, $2, CURRENT_TIMESTAMP)
             ON CONFLICT (session_id)
             DO UPDATE SET
                document_state = EXCLUDED.document_state,
                updated_at = CURRENT_TIMESTAMP`,
            [sessionId, documentState]
        );

        console.log(`Document saved for session ${sessionId}`);
    },
});

const PORT = Number(process.env.PORT || 1234);

const server = new Server({
    port: PORT,

    // Enable PostgreSQL persistence.
    extensions: [databaseExtension],

    async onAuthenticate({ token, documentName, connection }) {
        const sessionId = getSessionId(documentName);

        if (!token) {
            throw new Error("Invalid collaboration request");
        }

        const result = await validateCollaboration(
            sessionId,
            token
        );

        if (!result) {
            throw new Error("Collaboration authorization failed");
        }

        const readOnly = result.canEdit !== true;

        console.log(
            `Authorized: ${result.email}, ReadOnly: ${readOnly}`
        );

        return {
            user: { email: result.email },
            collaborationToken: token,
            sessionId,
            email: result.email,
            readOnly,
        };
    },

    async beforeHandleMessage({
                                  context,
                                  connection,
                                  documentName,
                              }) {
        let sessionId;

        try {
            sessionId = getSessionId(documentName);
        } catch {
            connection.readOnly = true;
            return;
        }

        if (!context?.collaborationToken) {
            connection.readOnly = true;
            return;
        }

        // Revalidate editing permission with Spring Boot.
        const result = await validateCollaboration(
            sessionId,
            context.collaborationToken
        );

        if (!result || result.canEdit !== true) {
            throw new Error(
                "Session editing permission denied or expired"
            );
        }
    },

    async onConnect({ documentName }) {
        console.log(`Client connected: ${documentName}`);
    },

    async onDisconnect({ documentName }) {
        console.log(`Client disconnected: ${documentName}`);
    },
});

// Start server only after PostgreSQL is reachable.
async function startServer() {
    try {
        await pool.query("SELECT 1");

        await pool.query(
            "SELECT 1 FROM collaboration_documents LIMIT 0"
        );

        console.log("PostgreSQL persistence connected");

        await server.listen();

        console.log(`Hocuspocus server running on port ${PORT}`);
    } catch (error) {
        console.error("Unable to start collaboration server:", error);
        await pool.end();
        process.exitCode = 1;
    }
}

// Graceful shutdown.
async function shutdown(signal) {
    console.log(`${signal} received. Shutting down...`);

    try {
        await server.destroy();
    } catch (error) {
        console.error("Hocuspocus shutdown error:", error);
    }

    try {
        await pool.end();
    } catch (error) {
        console.error("PostgreSQL shutdown error:", error);
    }

    process.exit(0);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

void startServer();
