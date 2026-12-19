'use strict';

const crypto = require('crypto');
const { MODES, MAPS, generateRoomCode } = require('../config/gameData');
const { GameRoomEngine } = require('./engine');
const { persistMatchResults } = require('../database/userMapper');
const { config } = require('../config/env');

class RoomManager {
  constructor(io, presenceService) {
    this.io = io;
    this.presenceService = presenceService;
    this.rooms = new Map(); // roomId -> roomRecord
    this.codeToRoomId = new Map(); // roomCode -> roomId
    this.userToRoomId = new Map(); // userId -> roomId
    this.invitations = new Map(); // inviteId -> inviteRecord
    this.tickIntervals = new Map(); // roomId -> IntervalHandle
  }

  serializeRoom(room) {
    return {
      id: room.id,
      code: room.code,
      isPrivate: room.isPrivate,
      ownerId: room.ownerId,
      modeId: room.modeId,
      mapId: room.mapId,
      maxPlayers: room.maxPlayers,
      status: room.status,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        username: p.username,
        equippedSkin: p.equippedSkin,
        equippedCosmetics: p.equippedCosmetics,
        level: p.level,
        rp: p.rp,
        tier: p.tier,
        isOwner: p.id === room.ownerId,
        ready: p.ready,
        connected: p.connected,
        team: p.team,
      })),
      createdAt: room.createdAt,
    };
  }

  listPublicRooms() {
    const out = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && (room.status === 'waiting' || room.modeId === 2)) {
        out.push(this.serializeRoom(room));
      }
    }
    return out;
  }

  getRoomById(roomId) {
    return this.rooms.get(roomId) || null;
  }

  getRoomByCode(code) {
    const id = this.codeToRoomId.get(String(code || '').toUpperCase());
    return id ? this.rooms.get(id) || null : null;
  }

  getRoomForUser(userId) {
    const id = this.userToRoomId.get(userId);
    return id ? this.rooms.get(id) || null : null;
  }

  createRoom({ owner, modeId, mapId, isPrivate, persist = false }) {
    const existing = this.getRoomForUser(owner.id);
    if (existing) this.leaveRoom(owner.id);

    const mode = MODES[modeId] || MODES[0];
    const safeMapId = MAPS[mapId] && owner.level >= MAPS[mapId].lv ? mapId : 0;

    let code = generateRoomCode();
    while (this.codeToRoomId.has(code)) code = generateRoomCode();

    const room = {
      id: crypto.randomUUID(),
      code,
      isPrivate: Boolean(isPrivate),
      ownerId: owner.id,
      modeId: mode.id,
      mapId: safeMapId,
      maxPlayers: mode.maxPlayers,
      status: 'waiting',
      players: new Map(),
      engine: null,
      isPersistentRoom: persist,
      createdAt: new Date().toISOString(),
    };

    room.players.set(owner.id, {
      id: owner.id,
      username: owner.username,
      equippedSkin: owner.equippedSkin,
      equippedCosmetics: owner.equippedCosmetics,
      level: owner.level,
      rp: owner.rp,
      tier: owner.tier,
      ready: true,
      connected: true,
      team: mode.isTeam ? 0 : -1,
    });

    this.rooms.set(room.id, room);
    this.codeToRoomId.set(room.code, room.id);
    this.userToRoomId.set(owner.id, room.id);

    this.presenceService.setStatus(owner.id, 'in_lobby', room.id);
    return room;
  }

  joinRoom({ user, room, inviteId = null }) {
    if (!room) return { error: 'Room not found.' };
    if (room.status === 'playing' && !room.players.has(user.id)) {
      return { error: 'This match is already in progress.' };
    }
    if (room.players.size >= room.maxPlayers && !room.players.has(user.id)) {
      return { error: 'Room is full.' };
    }

    if (room.isPrivate && !room.players.has(user.id) && user.id !== room.ownerId) {
      // Allow via valid invite or explicit code check performed by caller
      if (inviteId) {
        const inv = this.invitations.get(inviteId);
        if (
          !inv ||
          inv.inviteeId !== user.id ||
          inv.roomId !== room.id ||
          inv.status !== 'pending' ||
          inv.expiresAt <= Date.now()
        ) {
          return { error: 'Invitation is invalid or expired.' };
        }
        inv.status = 'accepted';
      }
    }

    const prevRoom = this.getRoomForUser(user.id);
    if (prevRoom && prevRoom.id !== room.id) {
      this.leaveRoom(user.id);
    }

    const mode = MODES[room.modeId] || MODES[0];
    const teamCounts = [0, 0];
    for (const p of room.players.values()) {
      if (p.team === 0 || p.team === 1) teamCounts[p.team] += 1;
    }

    const existingMember = room.players.get(user.id);
    if (existingMember) {
      existingMember.connected = true;
      if (room.engine) room.engine.setPlayerConnected(user.id, true);
    } else {
      room.players.set(user.id, {
        id: user.id,
        username: user.username,
        equippedSkin: user.equippedSkin,
        equippedCosmetics: user.equippedCosmetics,
        level: user.level,
        rp: user.rp,
        tier: user.tier,
        ready: true,
        connected: true,
        team: mode.isTeam ? (teamCounts[0] <= teamCounts[1] ? 0 : 1) : -1,
      });
    }

    this.userToRoomId.set(user.id, room.id);
    this.presenceService.setStatus(
      user.id,
      room.status === 'playing' ? 'in_match' : 'in_lobby',
      room.id,
    );

    return { room };
  }

  leaveRoom(userId) {
    const room = this.getRoomForUser(userId);
    if (!room) return null;

    this.userToRoomId.delete(userId);
    this.presenceService.setStatus(userId, 'online', null);

    if (room.status === 'playing' && room.engine) {
      room.engine.markPlayerQuitEarly(userId);
    }

    room.players.delete(userId);
    if (room.players.size === 0) {
      this.destroyRoom(room.id);
      return { destroyed: true, roomId: room.id };
    }

    if (room.ownerId === userId) {
      const nextOwner = room.players.values().next().value;
      room.ownerId = nextOwner.id;
    }

    const state = this.serializeRoom(room);
    this.io.to(`room:${room.id}`).emit('room:playerLeft', { userId, room: state });
    this.io.to(`room:${room.id}`).emit('room:state', state);
    return { destroyed: false, roomId: room.id, room: state };
  }

  updateRoomConfig(userId, { modeId, mapId }) {
    const room = this.getRoomForUser(userId);
    if (!room) return { error: 'Not in a room.' };
    if (room.ownerId !== userId) return { error: 'Only the room owner can change settings.' };
    if (room.status !== 'waiting') return { error: 'Cannot change settings during a match.' };

    if (modeId !== undefined && MODES[modeId]) {
      room.modeId = modeId;
      room.maxPlayers = MODES[modeId].maxPlayers;
      const isTeam = MODES[modeId].isTeam;
      let idx = 0;
      for (const p of room.players.values()) {
        p.team = isTeam ? idx % 2 : -1;
        idx += 1;
      }
    }
    if (mapId !== undefined && MAPS[mapId]) {
      room.mapId = mapId;
    }
    const state = this.serializeRoom(room);
    this.io.to(`room:${room.id}`).emit('room:state', state);
    return { room: state };
  }

  startMatch(roomId, requesterId = null) {
    const room = this.rooms.get(roomId);
    if (!room) return { error: 'Room not found.' };
    if (requesterId && room.ownerId !== requesterId) {
      return { error: 'Only the room owner can start the match.' };
    }
    if (room.status === 'playing') return { error: 'Match already running.' };

    const mode = MODES[room.modeId] || MODES[0];
    if (room.players.size < mode.minPlayers) {
      return {
        error: `${mode.n} requires at least ${mode.minPlayers} real online players.`,
      };
    }

    room.status = 'playing';
    room.engine = new GameRoomEngine({
      roomId: room.id,
      roomCode: room.code,
      modeId: room.modeId,
      mapId: room.mapId,
      players: Array.from(room.players.values()),
      onEnd: (summary) => this.handleMatchEnd(room, summary),
    });

    for (const p of room.players.values()) {
      this.presenceService.setStatus(p.id, 'in_match', room.id);
    }

    const state = this.serializeRoom(room);
    this.io.to(`room:${room.id}`).emit('room:started', state);
    this.io.to(`room:${room.id}`).emit('game:started', {
      room: state,
      snapshot: room.engine.getSnapshot(),
    });

    const tickMs = Math.round(1000 / config.tickRate);
    const dt = tickMs / 1000;
    const handle = setInterval(() => {
      if (!room.engine || room.status !== 'playing') {
        clearInterval(handle);
        this.tickIntervals.delete(room.id);
        return;
      }
      room.engine.step(dt);
      if (room.status === 'playing') {
        this.io.to(`room:${room.id}`).emit('game:snapshot', room.engine.getSnapshot());
      }
    }, tickMs);
    this.tickIntervals.set(room.id, handle);

    return { room: state };
  }

  handleMatchEnd(room, summary) {
    const handle = this.tickIntervals.get(room.id);
    if (handle) {
      clearInterval(handle);
      this.tickIntervals.delete(room.id);
    }
    room.status = 'ended';
    this.io.to(`room:${room.id}`).emit('game:ended', summary);

    for (const p of room.players.values()) {
      this.presenceService.setStatus(p.id, 'in_lobby', room.id);
    }

    // Persist authoritative match outcome and progression to PostgreSQL
    persistMatchResults({
      ...summary,
      isPersistentRoom: room.isPersistentRoom,
    });

    // Reset room back to waiting after a short beat so players can rematch
    setTimeout(() => {
      const current = this.rooms.get(room.id);
      if (!current) return;
      current.status = 'waiting';
      current.engine = null;
      this.io.to(`room:${current.id}`).emit('room:state', this.serializeRoom(current));
    }, 1500).unref();
  }

  createInvitation({ inviter, inviteeId, room }) {
    const id = crypto.randomUUID();
    const expiresAt = Date.now() + config.inviteTtlMs;
    const record = {
      id,
      roomId: room.id,
      roomCode: room.code,
      modeId: room.modeId,
      mapId: room.mapId,
      inviterId: inviter.id,
      inviteeId,
      inviter: {
        id: inviter.id,
        username: inviter.username,
        level: inviter.level,
        rp: inviter.rp,
        tier: inviter.tier,
        equippedSkin: inviter.equippedSkin,
        equippedCosmetics: inviter.equippedCosmetics,
        presence: 'in_lobby',
      },
      status: 'pending',
      expiresAt,
    };
    this.invitations.set(id, record);

    setTimeout(() => {
      const inv = this.invitations.get(id);
      if (inv && inv.status === 'pending') {
        inv.status = 'expired';
        this.io.to(`user:${inviteeId}`).emit('invite:expired', { id });
      }
    }, config.inviteTtlMs).unref();

    return {
      ...record,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  declineInvitation(userId, inviteId) {
    const inv = this.invitations.get(inviteId);
    if (!inv || inv.inviteeId !== userId) return false;
    inv.status = 'declined';
    return true;
  }

  destroyRoom(roomId) {
    const handle = this.tickIntervals.get(roomId);
    if (handle) {
      clearInterval(handle);
      this.tickIntervals.delete(roomId);
    }
    const room = this.rooms.get(roomId);
    if (room) {
      this.codeToRoomId.delete(room.code);
      this.rooms.delete(roomId);
    }
  }
}

module.exports = { RoomManager };
