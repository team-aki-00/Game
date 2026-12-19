'use strict';

const { consumeSocketTicket } = require('../auth/tokens');
const { getFullUserById } = require('../database/userMapper');
const { getPrisma } = require('../database/prisma');
const { QUICK_CHAT_MESSAGES, EMOTE_KEYS } = require('../config/gameData');
const {
  playerInputSchema,
  playerActionSchema,
  chatTextSchema,
  roomCreateSchema,
  roomJoinSchema,
  roomConfigSchema,
  uuidSchema,
  sanitizeText,
} = require('../validation/schemas');
const { isBlockedBetween } = require('../friends/service');

function createRateLimiter(maxPerWindow, windowMs) {
  const buckets = new Map();
  return (key) => {
    const now = Date.now();
    const list = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxPerWindow) return false;
    list.push(now);
    buckets.set(key, list);
    return true;
  };
}

function registerSocketHandlers(io, { presenceService, roomManager, matchmaker }) {
  const allowChat = createRateLimiter(8, 10_000);
  const allowInput = createRateLimiter(45, 1_000);
  const allowAction = createRateLimiter(12, 2_000);
  const allowInvite = createRateLimiter(5, 30_000);

  // Authenticate every Socket.IO connection via short-lived, single-use ticket.
  io.use(async (socket, next) => {
    try {
      const ticket = socket.handshake.auth?.ticket;
      const verified = consumeSocketTicket(ticket);
      if (!verified) {
        return next(new Error('Invalid or expired socket authentication ticket.'));
      }
      const user = await getFullUserById(verified.userId);
      if (!user) return next(new Error('Account not found.'));
      socket.data.user = user;
      socket.data.userId = user.id;
      return next();
    } catch (err) {
      return next(new Error('Socket authentication failed.'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId;
    const user = socket.data.user;

    socket.join(`user:${userId}`);
    socket.join('lobby');
    await presenceService.registerConnection(userId, socket.id);

    // Check if the player belongs to an active room (reconnection restore)
    const activeRoom = roomManager.getRoomForUser(userId);
    let restoredRoom = null;
    let restoredSnapshot = null;
    if (activeRoom) {
      socket.join(`room:${activeRoom.id}`);
      const member = activeRoom.players.get(userId);
      if (member) member.connected = true;
      if (activeRoom.engine) {
        activeRoom.engine.setPlayerConnected(userId, true);
        restoredSnapshot = activeRoom.engine.getSnapshot();
      }
      restoredRoom = roomManager.serializeRoom(activeRoom);
      await presenceService.setStatus(
        userId,
        activeRoom.status === 'playing' ? 'in_match' : 'in_lobby',
        activeRoom.id,
      );
    }

    socket.emit('session:ready', {
      userId,
      username: user.username,
      onlineCount: presenceService.getOnlineCount(),
      room: restoredRoom,
      snapshot: restoredSnapshot,
    });

    // Helper to refresh user profile snapshot before room/match operations
    async function freshUser() {
      const latest = await getFullUserById(userId);
      if (latest) socket.data.user = latest;
      return socket.data.user;
    }

    socket.on('queue:join', async (payload, ack) => {
      const modeId = Number(payload?.modeId);
      if (!Number.isInteger(modeId) || modeId < 0 || modeId > 5) {
        return ack?.({ ok: false, error: 'Invalid game mode.' });
      }
      const me = await freshUser();
      const result = matchmaker.enqueue(me, modeId);
      if (result.error) return ack?.({ ok: false, error: result.error });
      return ack?.({ ok: true, ...result });
    });

    socket.on('queue:leave', (_payload, ack) => {
      matchmaker.dequeue(userId);
      ack?.({ ok: true });
    });

    socket.on('room:create', async (payload, ack) => {
      const parsed = roomCreateSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid room settings.' });
      matchmaker.dequeue(userId);
      const me = await freshUser();
      const room = roomManager.createRoom({
        owner: me,
        modeId: parsed.data.modeId,
        mapId: parsed.data.mapId,
        isPrivate: parsed.data.isPrivate,
      });
      socket.join(`room:${room.id}`);
      const state = roomManager.serializeRoom(room);
      socket.emit('room:state', state);
      ack?.({ ok: true, room: state });
    });

    socket.on('room:join', async (payload, ack) => {
      const parsed = roomJoinSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid join request.' });
      matchmaker.dequeue(userId);

      let room = null;
      if (parsed.data.roomId) room = roomManager.getRoomById(parsed.data.roomId);
      else if (parsed.data.code) room = roomManager.getRoomByCode(parsed.data.code);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });

      if (room.isPrivate && !parsed.data.code && !payload?.inviteId && room.ownerId !== userId) {
        return ack?.({ ok: false, error: 'Private room requires a valid code or invitation.' });
      }

      const me = await freshUser();
      const res = roomManager.joinRoom({ user: me, room, inviteId: payload?.inviteId || null });
      if (res.error) return ack?.({ ok: false, error: res.error });

      socket.join(`room:${room.id}`);
      const state = roomManager.serializeRoom(room);
      io.to(`room:${room.id}`).emit('room:playerJoined', { userId, room: state });
      io.to(`room:${room.id}`).emit('room:state', state);
      ack?.({ ok: true, room: state });
    });

    socket.on('room:leave', (_payload, ack) => {
      const prev = roomManager.getRoomForUser(userId);
      if (prev) socket.leave(`room:${prev.id}`);
      roomManager.leaveRoom(userId);
      ack?.({ ok: true });
    });

    socket.on('room:config', (payload, ack) => {
      const parsed = roomConfigSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid room configuration.' });
      const res = roomManager.updateRoomConfig(userId, parsed.data);
      if (res.error) return ack?.({ ok: false, error: res.error });
      ack?.({ ok: true, room: res.room });
    });

    socket.on('room:invite', async (payload, ack) => {
      if (!allowInvite(userId)) {
        return ack?.({ ok: false, error: 'Please wait before sending more invitations.' });
      }
      const targetCheck = uuidSchema.safeParse(payload?.inviteeId);
      if (!targetCheck.success) return ack?.({ ok: false, error: 'Invalid player ID.' });
      const inviteeId = targetCheck.data;

      const room = roomManager.getRoomForUser(userId);
      if (!room) return ack?.({ ok: false, error: 'Join or create a room first.' });
      if (await isBlockedBetween(userId, inviteeId)) {
        return ack?.({ ok: false, error: 'Cannot invite this player.' });
      }

      const me = await freshUser();
      const inv = roomManager.createInvitation({ inviter: me, inviteeId, room });
      io.to(`user:${inviteeId}`).emit('invite:received', inv);
      ack?.({ ok: true, invitation: inv });
    });

    socket.on('room:inviteDecline', (payload, ack) => {
      const check = uuidSchema.safeParse(payload?.inviteId);
      if (check.success) roomManager.declineInvitation(userId, check.data);
      ack?.({ ok: true });
    });

    socket.on('room:start', (_payload, ack) => {
      const room = roomManager.getRoomForUser(userId);
      if (!room) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = roomManager.startMatch(room.id, userId);
      if (res.error) return ack?.({ ok: false, error: res.error });
      ack?.({ ok: true, room: res.room });
    });

    socket.on('player:input', (payload) => {
      if (!allowInput(userId)) return;
      const parsed = playerInputSchema.safeParse(payload);
      if (!parsed.success) return;
      const room = roomManager.getRoomForUser(userId);
      if (!room || !room.engine || room.status !== 'playing') return;
      room.engine.setPlayerInput(userId, parsed.data.seq, parsed.data.ix, parsed.data.iy);
    });

    socket.on('player:action', (payload, ack) => {
      if (!allowAction(userId)) return ack?.({ ok: false, error: 'Too many requests.' });
      const parsed = playerActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid action.' });
      const room = roomManager.getRoomForUser(userId);
      if (!room || !room.engine || room.status !== 'playing') {
        return ack?.({ ok: false, error: 'No active match.' });
      }
      const res = room.engine.performAction(userId, parsed.data.action);
      ack?.(res);
    });

    socket.on('chat:quick', (payload, ack) => {
      if (!allowChat(userId)) return ack?.({ ok: false, error: 'Slow down.' });
      const text = sanitizeText(payload?.message);
      if (!QUICK_CHAT_MESSAGES.has(text)) return ack?.({ ok: false, error: 'Invalid quick chat.' });
      const room = roomManager.getRoomForUser(userId);
      if (!room) return ack?.({ ok: false, error: 'Not in a room.' });
      if (room.engine) room.engine.setQuickChat(userId, text);
      io.to(`room:${room.id}`).emit('chat:message', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scope: 'match',
        senderId: userId,
        senderUsername: socket.data.user.username,
        roomId: room.id,
        body: text,
        createdAt: new Date().toISOString(),
        delivered: true,
      });
      ack?.({ ok: true });
    });

    socket.on('emote:play', (payload, ack) => {
      if (!allowAction(userId)) return ack?.({ ok: false, error: 'Slow down.' });
      const emote = String(payload?.emote || '');
      if (!EMOTE_KEYS.has(emote)) return ack?.({ ok: false, error: 'Invalid emote.' });
      const room = roomManager.getRoomForUser(userId);
      if (!room || !room.engine) return ack?.({ ok: false, error: 'No active match.' });
      room.engine.setEmote(userId, emote);
      ack?.({ ok: true });
    });

    socket.on('chat:message', async (payload, ack) => {
      if (!allowChat(userId)) return ack?.({ ok: false, error: 'Slow down.' });
      const parsed = chatTextSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid message.' });
      const body = sanitizeText(parsed.data.body);
      if (!body) return ack?.({ ok: false, error: 'Empty message.' });

      const prisma = getPrisma();
      const baseMsg = {
        scope: parsed.data.scope,
        senderId: userId,
        senderUsername: socket.data.user.username,
        body,
        createdAt: new Date().toISOString(),
        delivered: true,
      };

      try {
        if (parsed.data.scope === 'dm') {
          if (!parsed.data.recipientId) return ack?.({ ok: false, error: 'Recipient required.' });
          if (await isBlockedBetween(userId, parsed.data.recipientId)) {
            return ack?.({ ok: false, error: 'Cannot message this player.' });
          }
          const saved = await prisma.chatMessage.create({
            data: {
              scope: 'dm',
              senderId: userId,
              recipientId: parsed.data.recipientId,
              body,
            },
          });
          const msg = { ...baseMsg, id: saved.id, recipientId: parsed.data.recipientId };
          io.to(`user:${parsed.data.recipientId}`).emit('chat:message', msg);
          socket.emit('chat:message', msg);
          return ack?.({ ok: true, message: msg });
        }

        if (parsed.data.scope === 'room') {
          const room = roomManager.getRoomForUser(userId);
          if (!room) return ack?.({ ok: false, error: 'Not in a room.' });
          const msg = { ...baseMsg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, roomId: room.id };
          io.to(`room:${room.id}`).emit('chat:message', msg);
          return ack?.({ ok: true, message: msg });
        }

        // Global lobby chat
        const msg = { ...baseMsg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
        io.to('lobby').emit('chat:message', msg);
        return ack?.({ ok: true, message: msg });
      } catch (err) {
        console.error('[Trailmates Chat] Failed:', err.message);
        return ack?.({ ok: false, error: 'Message could not be sent.' });
      }
    });

    socket.on('disconnect', async () => {
      matchmaker.dequeue(userId);
      const room = roomManager.getRoomForUser(userId);
      if (room) {
        const member = room.players.get(userId);
        if (member) member.connected = false;
        if (room.engine && room.status === 'playing') {
          room.engine.setPlayerConnected(userId, false);
        }
        // Give disconnected players a 30s grace window to reconnect before removing from waiting room
        setTimeout(() => {
          const current = roomManager.getRoomForUser(userId);
          if (current && current.id === room.id && !presenceService.isOnline(userId)) {
            roomManager.leaveRoom(userId);
          }
        }, 30_000).unref();
      }
      await presenceService.unregisterConnection(userId, socket.id);
    });
  });
}

module.exports = { registerSocketHandlers };
