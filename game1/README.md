# Trailmates Online — Frontend (`game/`)

Standalone **Next.js 15 App Router** frontend for **Trailmates Online**. Connects exclusively to the live multiplayer backend (`server/`) over HTTPS BFF proxy routes and authenticated Socket.IO WebSockets. There is no offline mode, no legacy offline save loader, no bots, no demo accounts, and no embedded game server.

## Requirements

- **Node.js 24.x** (pinned in `package.json` `engines.node` and `.nvmrc`)
- Running Trailmates Online multiplayer backend (`https://host-axrz.go.altare.global` in production, or `http://localhost:4000` locally)

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL` | Yes | Public URL of the standalone Node.js 24 multiplayer backend used by the browser Socket.IO client (`https://host-axrz.go.altare.global`). |
| `MULTIPLAYER_SERVER_URL` | Yes | Server-side backend URL used by Next.js BFF API routes (falls back to `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL`). |
| `BFF_SESSION_ENCRYPTION_SECRET` | Yes | 32+ character random secret used to AES-256-GCM encrypt the HTTP-only session cookie. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `APP_URL` | Recommended | Public URL where this Next.js frontend is hosted. |

## Install & Run Locally

```bash
nvm use 24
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
2. Select **Node.js 24.x** in project runtime settings (matches `.nvmrc` and `engines.node`).
3. Add the environment variables above in project settings.
4. Build command: `npm run build`.
5. Add your exact deployed frontend origin (e.g., `https://your-trailmates-site.vercel.app`) to `CLIENT_ORIGINS` and `APP_BASE_URL` on the backend server.
