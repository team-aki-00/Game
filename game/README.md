# Trailmates Online — Frontend (`game/`)

Standalone **Next.js 15 App Router** frontend for **Trailmates Online**. Connects exclusively to the live multiplayer backend (`server/`) over HTTPS BFF proxy routes and authenticated Socket.IO WebSockets. There is no offline mode, no demo accounts, and no local game server inside this application.

## Requirements

- Node.js 20+
- Running Trailmates Online multiplayer backend (`https://host-axrz.go.altare.global` in production, or `http://localhost:4000` locally)

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL` | Yes | Public URL of the standalone Node.js multiplayer backend used by the browser Socket.IO client (`https://host-axrz.go.altare.global`). |
| `MULTIPLAYER_SERVER_URL` | Yes | Server-side backend URL used by Next.js BFF API routes (falls back to `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL`). |
| `BFF_SESSION_ENCRYPTION_SECRET` | Yes | 32+ character random secret used to AES-256-GCM encrypt the HTTP-only session cookie. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `APP_URL` | Recommended | Public URL where this Next.js frontend is hosted. |

## Install & Run Locally

```bash
npm install
npm run dev
```

The frontend runs on `http://localhost:3000`.

## Scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `next dev -p 3000` | Start local development server |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript type checking |
| `lint` | `eslint .` | Lint all frontend source files |
| `build` | `next build` | Create production build (`output: 'standalone'`) |
| `start` | `next start -p 3000` | Serve production build on port 3000 |

## Deployment (Vercel / Next.js Host)

1. Set the project **Root Directory** to `game`.
2. Add the environment variables above in your host's project settings.
3. Keep the default build command (`npm run build`).
4. Ensure your deployed frontend origin (e.g., `https://your-trailmates-site.vercel.app`) is listed in `CLIENT_ORIGINS` and `APP_BASE_URL` on the backend server.

## Architecture Notes

- **BFF API routes** (`app/api/auth/*`, `app/api/proxy/[...path]`, `app/api/socket-ticket`, `app/api/health`) keep JWT access/refresh tokens encrypted inside HTTP-only cookies.
- **Socket.IO auth** requests a short-lived, single-use ticket from `POST /api/socket-ticket` before connecting directly to `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL`.
- **Game engine** (`game/`) separates authoritative networking (`multiplayer/socketClient.ts`), Canvas2D rendering (`rendering/`), and shared rules/types/constants (`shared/`).
