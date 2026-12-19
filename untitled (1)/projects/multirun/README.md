# Trailmates Online — Dedicated Multiplayer Server

Independent Node.js + Express + Socket.IO + PostgreSQL (Prisma) backend for **Trailmates Online**.

- **Mandatory Entry File**: `projects/multirun/multiserver.js`
- **Production URL**: `https://host-axrz.go.altare.global`
- **Bind Address**: `0.0.0.0` on `process.env.PORT` (default `4000` for local development)

## Deployment (Altare / Node.js Host)

1. Set the project root to `projects/multirun`.
2. Configure environment variables from `.env.example`:
   - `NODE_ENV=production`
   - `PORT` (assigned automatically by your host)
   - `DATABASE_URL` (PostgreSQL connection string)
   - `JWT_ACCESS_SECRET` (random 64+ hex string)
   - `JWT_REFRESH_SECRET` (random 64+ hex string)
   - `CLIENT_ORIGINS` (comma-separated exact Next.js frontend origins, no wildcard)
   - `APP_BASE_URL` (public Next.js frontend URL for email links)
   - `EMAIL_PROVIDER_API_KEY` (Resend API key for verification & password resets)
   - `EMAIL_FROM` (verified sender address)
   - `GAME_TICK_RATE=25`
3. Install dependencies and run migrations:
   ```bash
   npm install
   npx prisma generate
   npx prisma migrate deploy
   ```
4. Start the persistent server:
   ```bash
   npm start
   ```
5. Verify health endpoint:
   ```bash
   GET https://host-axrz.go.altare.global/health
   ```

## Socket.IO Protocol

Clients authenticate via a **short-lived, single-use ticket** obtained from `POST /api/socket-ticket` (passed as `io(url, { auth: { ticket } })`).

### Client -> Server Events
- `queue:join` `{ modeId }`
- `queue:leave` `{}`
- `room:create` `{ modeId, mapId, isPrivate }`
- `room:join` `{ code?, roomId?, inviteId? }`
- `room:leave` `{}`
- `room:config` `{ modeId?, mapId? }`
- `room:invite` `{ inviteeId }`
- `room:inviteDecline` `{ inviteId }`
- `room:start` `{}`
- `player:input` `{ seq, ix, iy }`
- `player:action` `{ action: "hit" | "boost" }`
- `chat:quick` `{ message: "Hi!" | "Nice!" | "Help!" | "GG" }`
- `emote:play` `{ emote: "wave" | "dance" | "cheer" | "laugh" }`
- `chat:message` `{ scope: "lobby" | "room" | "dm", body, recipientId? }`

### Server -> Client Events
- `session:ready` `{ userId, username, onlineCount, room, snapshot }`
- `queue:status` `{ inQueue, modeId, modeName?, waitingCount, neededCount, matched?, roomId? }`
- `room:state`, `room:playerJoined`, `room:playerLeft`, `room:started`
- `game:started`, `game:snapshot`, `game:ended`
- `friend:requestReceived`, `friend:requestAccepted`, `friend:presenceChanged`
- `invite:received`, `invite:expired`
- `chat:message`
