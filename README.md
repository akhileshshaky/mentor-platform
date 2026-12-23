# 1-on-1 Mentor–Student Platform

A real-time mentoring workspace that brings session management, collaborative code editing, chat, and video communication into one application. The platform is designed for one mentor and one student to work together in a private session.

## Live Application

- **Frontend:** https://frontend-eosin-phi-80.vercel.app/
- **Backend API:** https://mentor-platform-vnb0.onrender.com
- **Source code:** https://github.com/akhileshshaky/mentor-platform

> The backend and collaboration services may take a short time to wake up when hosted on free or idle infrastructure.

## Key Features

- **Role-based authentication:** Separate Mentor and Student experiences, with protected resources.
- **Session management:** Mentors can create and schedule mentoring sessions; students can access sessions they are authorized to join.
- **Collaborative code editor:** Monaco Editor with Yjs-based shared document synchronization and participant presence.
- **Session chat:** Real-time mentor–student messaging scoped to a session.
- **Video calling:** One-to-one browser video communication using WebRTC, with microphone, camera, and call controls.
- **Persistent data:** PostgreSQL stores application data; collaborative document state is persisted by the collaboration service.
- **Deployment:** Frontend hosted on Vercel; Spring Boot backend and collaboration service hosted on Render.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS |
| Code editor | Monaco Editor |
| Collaborative editing | Yjs, y-monaco, Hocuspocus |
| Real-time messaging | WebSocket, STOMP |
| Video | WebRTC |
| Backend | Java 27, Spring Boot 4.2, Spring Web MVC |
| Security | Spring Security, JWT |
| Persistence | PostgreSQL, Spring Data JPA, Hibernate |
| Collaboration service | Node.js, Hocuspocus, PostgreSQL |
| Build tools | Maven, npm |
| Hosting | Vercel, Render |

## Architecture Overview

```text
                         ┌─────────────────────────────┐
                         │       Next.js Frontend      │
                         │  Mentor / Student Workspace │
                         │                             │
                         │  Monaco + Yjs   Chat        │
                         │  WebRTC         Session UI  │
                         └───────┬───────────┬─────────┘
                                 │           │
                      REST / STOMP│           │Yjs WebSocket
                                 │           │
                 ┌───────────────▼──┐   ┌────▼────────────────┐
                 │ Spring Boot API  │   │ Hocuspocus Server   │
                 │ JWT / Security   │◄──│ Collaboration Auth  │
                 │ Sessions / Chat  │   │ Yjs Document Sync   │
                 └────────┬─────────┘   └─────────┬───────────┘
                          │                       │
                          └───────────┬───────────┘
                                      │
                              ┌───────▼───────┐
                              │  PostgreSQL   │
                              │ App + Yjs data│
                              └───────────────┘

                  WebRTC media is exchanged peer-to-peer
                  between the mentor's and student's browsers.
```

The Spring Boot application handles authentication, authorization, session workflows, chat APIs, and WebSocket signaling. The Hocuspocus service handles Yjs document synchronization and persistence. WebRTC carries audio/video media between browsers; the backend is used for signaling rather than transporting the media stream.

## Repository Structure

```text
mentor-platform/
├── backend/
│   ├── src/
│   │   ├── main/
│   │   │   ├── java/                 # Controllers, services, entities,
│   │   │   │                         # repositories, security and config
│   │   │   └── resources/
│   │   │       └── application.properties
│   │   └── test/
│   ├── Dockerfile
│   ├── pom.xml
│   └── mvnw / mvnw.cmd
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/               # Chat, code editor and video call
│   │   └── lib/                      # Auth, session and WebSocket helpers
│   ├── package.json
│   └── next.config.ts
│
├── collaboration-server/
│   ├── server.js                     # Hocuspocus + PostgreSQL integration
│   └── package.json
│
└── README.md
```

## Prerequisites

Install the following before running the project locally:

- Java 27 (or the Java version configured by the project)
- Node.js and npm
- PostgreSQL
- Git
- Maven (optional if using the included Maven Wrapper)

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/akhileshshaky/mentor-platform.git
cd mentor-platform
```

### 2. Configure PostgreSQL

Create a PostgreSQL database for the application. For example:

```sql
CREATE DATABASE mentor_platform_db;
```

Use a dedicated database user with the required permissions. Configure the database connection values in the backend environment.

### 3. Configure the backend

The backend reads these environment variables (do not commit real values):

| Variable | Purpose |
|---|---|
| `DB_URL` | JDBC URL, e.g. `jdbc:postgresql://localhost:5432/mentor_platform_db` |
| `DB_USERNAME` | PostgreSQL username |
| `DB_PASSWORD` | PostgreSQL password |
| `JWT_SECRET` | Secret used to sign JWTs |
| `ADMIN_BOOTSTRAP_ENABLED` | Enables or disables initial admin bootstrap; keep disabled after setup |
| `ADMIN_BOOTSTRAP_NAME` | Initial admin name, when bootstrap is enabled |
| `ADMIN_BOOTSTRAP_EMAIL` | Initial admin email, when bootstrap is enabled |
| `ADMIN_BOOTSTRAP_PASSWORD` | Initial admin password, when bootstrap is enabled |

The application properties also define the server port (default `8080`). Supply secrets through your local environment or deployment provider's secret manager.

Run the backend:

**Windows**
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

**macOS / Linux**
```bash
cd backend
./mvnw spring-boot:run
```

The backend should be available at `http://localhost:8080`.

### 4. Configure and run the collaboration server

The collaboration server requires access to the same PostgreSQL database and to the backend's internal collaboration-validation endpoint.

Create `collaboration-server/.env` locally (this file must not be committed):

```dotenv
PORT=1234
SPRING_BOOT_URL=http://localhost:8080
COLLAB_SERVICE_SECRET=replace_with_the_same_secret_configured_for_the_backend

DB_HOST=localhost
DB_PORT=5432
DB_NAME=mentor_platform_db
DB_USER=your_database_user
DB_PASSWORD=your_database_password
```

The `COLLAB_SERVICE_SECRET` must match the corresponding backend configuration. Keep it private.

Install dependencies and start the service:

```bash
cd collaboration-server
npm install
npm start
```

The collaboration server listens on `PORT` (default `1234`). Ensure the `collaboration_documents` table exists in the configured PostgreSQL database before starting the service.

### 5. Configure and run the frontend

Create `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
NEXT_PUBLIC_COLLAB_URL=ws://localhost:1234
```

Install dependencies and start Next.js:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

For a production frontend, set the same environment variables to the deployed backend and collaboration WebSocket endpoints in the hosting provider's environment settings. The collaboration URL must use `wss://` when served over HTTPS.

## Available Frontend Commands

Run these commands from `frontend/`:

```bash
npm run dev       # Start the development server
npm run build     # Create a production build
npm run start     # Start the production server
npm run lint      # Run ESLint
```

## Security Notes

- Public registration creates Student accounts. Mentor account creation is restricted to the protected administrator workflow.
- Session access must be checked against the authenticated user's role and session membership.
- The collaboration service validates access with the backend before authorizing a Yjs document connection and rechecks edit permission.
- Never commit `.env`, `.env.local`, database passwords, JWT signing secrets, service secrets, or administrator credentials.
- Use HTTPS/WSS in production and rotate any credential that may have been exposed.

## Testing and Verification

The deployed application has been brought up and the main workspace integrations have been exercised. The following areas should be included in a repeatable regression pass when making changes:

1. Sign in separately as a Mentor and a Student.
2. Open the same authorized session from both accounts.
3. Confirm edits synchronize in both directions in the collaborative editor.
4. Exchange chat messages and verify the expected history behavior after refresh/re-entry.
5. Verify two-way audio/video, microphone mute, camera toggle, and call termination.
6. Verify session start/end/expiry behavior and unauthorized-session access restrictions.
7. Check reconnect behavior after refreshing or temporarily disconnecting a participant.

## Deployment

| Component | Hosting | Address |
|---|---|---|
| Frontend | Vercel | https://frontend-eosin-phi-80.vercel.app/ |
| Spring Boot backend | Render | https://mentor-platform-vnb0.onrender.com |
| Hocuspocus collaboration service | Render | https://mentor-platform-collaboration.onrender.com |

Configure production environment variables in the hosting dashboards. Do not place production secrets in this README or in source control.

## Future Documentation

- System architecture diagram (separate high-resolution image)
- Database ER diagram
- Application screenshots and demo walkthrough

## Author

**Akhilesh Shakya**  
Individual Internship Project — Labmentix

## License

No license has been specified for this repository. All rights reserved unless a license is added by the repository owner.