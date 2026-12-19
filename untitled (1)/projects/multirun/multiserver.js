'use strict';

require('dotenv').config();

const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const { Server: SocketIOServer } = require('socket.io');

const { config, isOriginAllowed } = require('./src/config/env');
const { getPrisma, disconnectPrisma } = require('./src/database/prisma');
const {
  hashToken,
  generateOpaqueToken,
  signAccessToken,
  verifyAccessToken,
  issueSocketTicket,
} = require('./src/auth/tokens');
const { sendVerificationEmail, sendPasswordResetEmail } = require('./src/auth/email');
const {
  fullUserInclude,
  serializeFullUser,
  getFullUserById,
  getPublicUserById,
  purchaseOrEquipItem,
  claimDailyReward,
  claimAchievement,
  getLeaderboard,
} = require('./src/database/userMapper');
const {
  searchPlayers,
  listFriendsAndRequests,
  sendFriendRequest,
  respondFriendRequest,
  removeFriend,
  blockPlayer,
  unblockPlayer,
} = require('./src/friends/service');
const { PresenceService } = require('./src/presence/service');
const { RoomManager } = require('./src/rooms/roomManager');
const { Matchmaker } = require('./src/matchmaking/matchmaker');
const { registerSocketHandlers } = require('./src/socket/registerHandlers');
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  shopPurchaseSchema,
  settingsSchema,
  reportSchema,
  uuidSchema,
} = require('./src/validation/schemas');

const app = express();
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '64kb' }));

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server BFF requests (no Origin header) and exact allowlisted origins.
      if (!origin || isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error('CORS origin denied'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  }),
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Please slow down.' },
});

app.use('/api', apiLimiter);

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin(origin, callback) {
      if (!origin || isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error('Socket CORS denied'));
    },
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingInterval: 20_000,
  pingTimeout: 25_000,
  maxHttpBufferSize: 16 * 1024,
});

const presenceService = new PresenceService(io);
const roomManager = new RoomManager(io, presenceService);
const matchmaker = new Matchmaker(io, roomManager);
registerSocketHandlers(io, { presenceService, roomManager, matchmaker });

// Auth middleware
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const payload = verifyAccessToken(token);
    req.userId = payload.sub;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid.' });
  }
}

async function createSessionTokens(user, req, rememberSession = true) {
  const prisma = getPrisma();
  const accessToken = signAccessToken(user);
  const refreshToken = generateOpaqueToken(48);
  const ttlDays = rememberSession ? config.refreshTokenTtlDays : 1;
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);

  await prisma.authSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
      ipAddress: String(req.ip || '').slice(0, 64),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, expiresAt: expiresAt.toISOString() };
}

// Health check for hosting provider probes
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'trailmates-multiserver',
    onlinePlayers: presenceService.getOnlineCount(),
    activeRooms: roomManager.rooms.size,
    uptimeSec: Math.round(process.uptime()),
  });
});

// ======================== AUTH ROUTES ========================

app.post('/api/auth/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
  }
  const { username, email, password } = parsed.data;
  const usernameLower = username.toLowerCase();

  try {
    const prisma = getPrisma();
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { usernameLower }] },
      select: { email: true, usernameLower: true },
    });
    if (existing) {
      return res.status(409).json({
        error:
          existing.email === email
            ? 'An account with this email already exists.'
            : 'That username is already taken.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email,
        username,
        usernameLower,
        passwordHash,
        profile: { create: {} },
        currency: { create: { bankCoins: 0, gems: 0 } },
        progression: { create: {} },
        presence: { create: { status: 'online' } },
        leaderboardStat: { create: {} },
      },
      include: fullUserInclude,
    });

    const verifyToken = generateOpaqueToken(32);
    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(verifyToken),
        expiresAt: new Date(Date.now() + 24 * 3600_000),
      },
    });
    sendVerificationEmail(email, username, verifyToken).catch(() => {});

    const tokens = await createSessionTokens(user, req, true);
    return res.status(201).json({
      user: serializeFullUser(user),
      ...tokens,
    });
  } catch (err) {
    console.error('[Auth Register]', err.message);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login credentials.' });
  }
  const { email, password, rememberSession } = parsed.data;

  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { email },
      include: fullUserInclude,
    });
    if (!user) return res.status(401).json({ error: 'Invalid email or password.' });

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(401).json({ error: 'Invalid email or password.' });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await createSessionTokens(user, req, rememberSession);
    return res.json({ user: serializeFullUser(user), ...tokens });
  } catch (err) {
    console.error('[Auth Login]', err.message);
    return res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

app.post('/api/auth/refresh', authLimiter, async (req, res) => {
  const rawRefresh = String(req.body?.refreshToken || '');
  if (rawRefresh.length < 20) return res.status(401).json({ error: 'Refresh token missing.' });

  try {
    const prisma = getPrisma();
    const tokenHash = hashToken(rawRefresh);
    const session = await prisma.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: { include: fullUserInclude } },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }

    // Rotate refresh token atomically
    await prisma.authSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await createSessionTokens(session.user, req, true);
    return res.json({
      user: serializeFullUser(session.user),
      ...tokens,
    });
  } catch (err) {
    console.error('[Auth Refresh]', err.message);
    return res.status(500).json({ error: 'Could not refresh session.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const rawRefresh = String(req.body?.refreshToken || '');
  if (rawRefresh.length >= 20) {
    try {
      const prisma = getPrisma();
      await prisma.authSession.updateMany({
        where: { refreshTokenHash: hashToken(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch (err) {
      console.error('[Auth Logout]', err.message);
    }
  }
  return res.json({ ok: true });
});

app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email address.' });
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (user) {
      const token = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 3600_000),
        },
      });
      sendPasswordResetEmail(user.email, user.username, token).catch(() => {});
    }
    // Always return identical response to prevent account enumeration
    return res.json({ ok: true, message: 'If an account matches that email, a reset link has been sent.' });
  } catch (err) {
    console.error('[Auth Forgot]', err.message);
    return res.status(500).json({ error: 'Request failed.' });
  }
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });

  try {
    const prisma = getPrisma();
    const row = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(parsed.data.token) },
    });
    if (!row || row.usedAt || row.expiresAt <= new Date()) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      prisma.authSession.updateMany({ where: { userId: row.userId }, data: { revokedAt: new Date() } }),
    ]);
    return res.json({ ok: true, message: 'Password updated. Please sign in.' });
  } catch (err) {
    console.error('[Auth Reset]', err.message);
    return res.status(500).json({ error: 'Could not reset password.' });
  }
});

app.post('/api/auth/verify-email', authLimiter, async (req, res) => {
  const parsed = verifyEmailSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid verification token.' });

  try {
    const prisma = getPrisma();
    const row = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(parsed.data.token) },
    });
    if (!row || row.usedAt || row.expiresAt <= new Date()) {
      return res.status(400).json({ error: 'Verification link is invalid or expired.' });
    }
    await prisma.$transaction([
      prisma.user.update({
        where: { id: row.userId },
        data: { emailVerified: true, emailVerifiedAt: new Date() },
      }),
      prisma.emailVerificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
    return res.json({ ok: true, message: 'Email verified! You can now play Trailmates Online.' });
  } catch (err) {
    console.error('[Auth Verify]', err.message);
    return res.status(500).json({ error: 'Verification failed.' });
  }
});

// ======================== SOCKET TICKET ========================

app.post('/api/socket-ticket', requireAuth, async (req, res) => {
  const user = await getFullUserById(req.userId);
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  return res.json(issueSocketTicket(user));
});

// ======================== PROFILE & ECONOMY ========================

app.get('/api/profile/me', requireAuth, async (req, res) => {
  const user = await getFullUserById(req.userId);
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  return res.json({ user });
});

app.patch('/api/profile/settings', requireAuth, async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid settings.' });
  try {
    const prisma = getPrisma();
    await prisma.userProfile.update({
      where: { userId: req.userId },
      data: parsed.data,
    });
    const user = await getFullUserById(req.userId);
    return res.json({ user });
  } catch (err) {
    console.error('[Profile Settings]', err.message);
    return res.status(500).json({ error: 'Could not update settings.' });
  }
});

app.get('/api/players/:id', requireAuth, async (req, res) => {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Invalid player ID.' });
  }
  const summary = await getPublicUserById(req.params.id);
  if (!summary) return res.status(404).json({ error: 'Player not found.' });
  return res.json({ player: summary });
});

app.post('/api/shop/purchase', requireAuth, async (req, res) => {
  const parsed = shopPurchaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid purchase request.' });
  try {
    const user = await purchaseOrEquipItem(req.userId, parsed.data.category, parsed.data.itemId);
    return res.json({ user });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Purchase failed.' });
  }
});

app.post('/api/daily/claim', requireAuth, async (req, res) => {
  try {
    const result = await claimDailyReward(req.userId);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not claim daily reward.' });
  }
});

app.post('/api/achievements/claim', requireAuth, async (req, res) => {
  const id = String(req.body?.achievementId || '');
  if (!id || id.length > 20) return res.status(400).json({ error: 'Invalid achievement ID.' });
  try {
    const user = await claimAchievement(req.userId, id);
    return res.json({ user });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not claim achievement.' });
  }
});

// ======================== FRIENDS ========================

app.get('/api/friends', requireAuth, async (req, res) => {
  try {
    const data = await listFriendsAndRequests(req.userId, roomManager);
    return res.json(data);
  } catch (err) {
    console.error('[Friends List]', err.message);
    return res.status(500).json({ error: 'Failed to load friends.' });
  }
});

app.get('/api/friends/search', requireAuth, async (req, res) => {
  try {
    const results = await searchPlayers(req.userId, req.query.q);
    return res.json({ players: results });
  } catch (err) {
    console.error('[Friends Search]', err.message);
    return res.status(500).json({ error: 'Search failed.' });
  }
});

app.post('/api/friends/request', requireAuth, async (req, res) => {
  const parsed = uuidSchema.safeParse(req.body?.receiverId);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid player ID.' });
  try {
    const request = await sendFriendRequest(req.userId, parsed.data);
    io.to(`user:${parsed.data}`).emit('friend:requestReceived', {
      id: request.id,
      direction: 'incoming',
      player: {
        id: request.sender.id,
        username: request.sender.username,
        level: request.sender.progression?.level ?? 1,
        rp: request.sender.progression?.rp ?? 0,
        equippedSkin: request.sender.profile?.equippedSkin ?? 0,
      },
      createdAt: request.createdAt.toISOString(),
    });
    return res.status(201).json({ ok: true, requestId: request.id });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not send request.' });
  }
});

app.post('/api/friends/request/:id/respond', requireAuth, async (req, res) => {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Invalid request ID.' });
  }
  const action = String(req.body?.action || '');
  try {
    const result = await respondFriendRequest(req.userId, req.params.id, action);
    if (action === 'accept' && result?.senderId) {
      io.to(`user:${result.senderId}`).emit('friend:requestAccepted', { userId: req.userId });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to respond.' });
  }
});

app.delete('/api/friends/:friendId', requireAuth, async (req, res) => {
  if (!uuidSchema.safeParse(req.params.friendId).success) {
    return res.status(400).json({ error: 'Invalid friend ID.' });
  }
  await removeFriend(req.userId, req.params.friendId);
  return res.json({ ok: true });
});

app.post('/api/friends/block', requireAuth, async (req, res) => {
  const parsed = uuidSchema.safeParse(req.body?.blockedId);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid player ID.' });
  try {
    await blockPlayer(req.userId, parsed.data);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not block player.' });
  }
});

app.post('/api/friends/unblock', requireAuth, async (req, res) => {
  const parsed = uuidSchema.safeParse(req.body?.blockedId);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid player ID.' });
  await unblockPlayer(req.userId, parsed.data);
  return res.json({ ok: true });
});

// ======================== ROOMS, CHAT, LEADERBOARD, REPORTS ========================

app.get('/api/rooms', requireAuth, (_req, res) => {
  return res.json({ rooms: roomManager.listPublicRooms() });
});

app.get('/api/leaderboard', requireAuth, async (req, res) => {
  try {
    const category = ['rp', 'wins', 'level', 'coins'].includes(String(req.query.category))
      ? String(req.query.category)
      : 'rp';
    const entries = await getLeaderboard(category, 50);
    return res.json({ category, entries });
  } catch (err) {
    console.error('[Leaderboard]', err.message);
    return res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
});

app.get('/api/chat/dm/:friendId', requireAuth, async (req, res) => {
  if (!uuidSchema.safeParse(req.params.friendId).success) {
    return res.status(400).json({ error: 'Invalid player ID.' });
  }
  try {
    const prisma = getPrisma();
    const rows = await prisma.chatMessage.findMany({
      where: {
        scope: 'dm',
        OR: [
          { senderId: req.userId, recipientId: req.params.friendId },
          { senderId: req.params.friendId, recipientId: req.userId },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 60,
      include: { sender: { select: { username: true } } },
    });
    return res.json({
      messages: rows.map((r) => ({
        id: r.id,
        scope: r.scope,
        senderId: r.senderId,
        senderUsername: r.sender.username,
        recipientId: r.recipientId,
        body: r.body,
        createdAt: r.createdAt.toISOString(),
        delivered: true,
      })),
    });
  } catch (err) {
    console.error('[Chat DM History]', err.message);
    return res.status(500).json({ error: 'Failed to load messages.' });
  }
});

app.post('/api/reports', requireAuth, async (req, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid report.' });
  try {
    const prisma = getPrisma();
    await prisma.abuseReport.create({
      data: {
        reporterId: req.userId,
        reportedUserId: parsed.data.reportedUserId,
        reason: parsed.data.reason,
        messageExcerpt: parsed.data.messageExcerpt,
      },
    });
    return res.status(201).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Could not submit report.' });
  }
});

// Fallback error handler
app.use((err, _req, res, _next) => {
  if (err && err.message && err.message.includes('CORS')) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  console.error('[Trailmates Unhandled]', err);
  return res.status(500).json({ error: 'Internal server error.' });
});

httpServer.listen(config.port, config.host, () => {
  console.log(
    `[Trailmates Multiserver] Listening on http://${config.host}:${config.port} (tickRate=${config.tickRate}Hz)`,
  );
});

async function shutdown() {
  console.log('[Trailmates Multiserver] Shutting down gracefully...');
  io.close();
  httpServer.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = { app, httpServer, io };
