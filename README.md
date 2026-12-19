# Trailmates Online — Frontend (`game/`)

Standalone **Next.js 15 App Router** frontend for **Trailmates Online**. Connects exclusively to the separately hosted Node.js 24 multiplayer backend (`https://host-axrz.go.altare.global`) over HTTPS BFF routes and authenticated Socket.IO WebSockets. No offline mode, no bots, no legacy offline saves, no email verification, and no embedded backend server.

## Vercel Deployment (`https://github.com/team-aki-00/Game`)

Because the contents of `game/` are uploaded directly to the root of `team-aki-00/Game`, configure Vercel at the **repository root**:

| Setting | Value |
| --- | --- |
| Git Repository | `team-aki-00/Game` |
| Branch | `main` |
| Framework Preset | `Next.js` |
| Root Directory | `.` (blank / default — **do not** set to `game/`) |
| Install Command | Default (`npm install`, or `npm ci` once a clean `package-lock.json` is committed) |
| Build Command | `npm run build` |
| Output Directory | Next.js default |
| Node.js Version | `24.x` (matches `.nvmrc` and `engines.node`) |

### Required Vercel Environment Variables

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_MULTIPLAYER_SERVER_URL` | `https://host-axrz.go.altare.global` |
| `MULTIPLAYER_SERVER_URL` | `https://host-axrz.go.altare.global` |
| `BFF_SESSION_ENCRYPTION_SECRET` | Random 64-hex secret (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `APP_URL` | `https://game-xfn5oq9c1-aki-0dbf.vercel.app` |

### Required CORS Setting on the Separate VPS Backend

In the VPS backend environment (`CLIENT_ORIGINS`), list your exact deployed frontend origins without trailing slashes or wildcards:

```env
CLIENT_ORIGINS=https://game-xfn5oq9c1-aki-0dbf.vercel.app,https://game-git-main-aki-0dbf.vercel.app
```

## Notes on Tailwind CSS v4 & npm Warnings

- **Fixed `Cannot find module 'autoprefixer'`**: this app uses Tailwind CSS v4 (`@tailwindcss/postcss: 4.1.11`, `tailwindcss: 4.1.11`, `postcss: ^8.5.6`, and `@import "tailwindcss";` in `styles/globals.css`), which handles vendor prefixing natively. `autoprefixer` has been removed from `postcss.config.mjs`.
- **Fixed `@tailwindcss/oxide@4.1.11` install-script warning**: `package.json` includes targeted `"allowScripts": { "@tailwindcss/oxide@4.1.11": true }`.
- **`npm warn Unknown env config "cache-dir"`**: there is no `.npmrc` in this repository; that warning originates from the Vercel build runner environment itself and does not break installation or builds.

## Local Development

```bash
nvm use 24
cp .env.example .env.local
npm install
npm run dev
```

For production verification locally:

```bash
npm run typecheck
npm run lint
npm run build
npm start
```

Open `http://localhost:3000`.
