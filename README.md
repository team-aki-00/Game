# Trailmates Online — Frontend (`game/`)

Standalone **Next.js 15 App Router** frontend for **Trailmates Online**. Connects exclusively to the live Node.js 24 multiplayer backend (`server/`) over HTTPS BFF routes and authenticated Socket.IO WebSockets. No offline mode, no bots, no legacy offline saves, no email verification, and no embedded game server.

## Requirements

- **Node.js 24.x** (pinned in `package.json` and `.nvmrc`)
- Running Trailmates Online multiplayer backend (`https://host-axrz.go.altare.global` in production, or `http://localhost:4000` locally)

## Environment Variables

Copy `.env.example` to `.env.local`:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL` | Yes | Public URL of the standalone Node.js 24 backend (`https://host-axrz.go.altare.global`). |
| `MULTIPLAYER_SERVER_URL` | Yes | Server-side URL for Next.js BFF API routes (falls back to `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL`). |
| `BFF_SESSION_ENCRYPTION_SECRET` | Yes | 32+ character random secret used to AES-256-GCM encrypt the HTTP-only session cookie. |
| `APP_URL` | Recommended | Public URL where this Next.js frontend is hosted. |

## Install & Run Locally

```bash
nvm use 24
npm install
npm run dev
```

Open `http://localhost:3000`.

## Authentication Flows

- **Register**: username, email, password, confirm password -> enters the online game immediately.
- **Login**: email **or** username + password.
- **Change Password**: available to signed-in players on `/settings` (signs out other active devices). Forgotten passwords require manual administrator recovery.

## Deployment (Vercel)

1. Set **Root Directory** to `game`.
2. Select **Node.js 24.x**.
3. Configure the environment variables above.
4. Build command: `npm run build`.
5. Add your exact deployed frontend origin to `CLIENT_ORIGINS` on the backend server.
