'use strict';

const { MODES } = require('../config/gameData');

/**
 * Real-player matchmaking queue. Never fills missing slots with bots.
 */
class Matchmaker {
  constructor(io, roomManager) {
    this.io = io;
    this.roomManager = roomManager;
    this.queues = new Map(); // modeId -> Array<{ user, joinedAt }>
    for (let id = 0; id < MODES.length; id += 1) {
      this.queues.set(id, []);
    }
  }

  enqueue(user, modeId) {
    const mode = MODES[modeId];
    if (!mode) return { error: 'Invalid game mode.' };
    this.dequeue(user.id);

    const queue = this.queues.get(mode.id);
    queue.push({ user, joinedAt: Date.now() });

    this.broadcastQueueStatus(mode.id);
    this.tryFormMatches(mode.id);
    return { ok: true, modeId: mode.id, position: queue.findIndex((e) => e.user.id === user.id) + 1 };
  }

  dequeue(userId) {
    let removedMode = null;
    for (const [modeId, queue] of this.queues.entries()) {
      const idx = queue.findIndex((e) => e.user.id === userId);
      if (idx >= 0) {
        queue.splice(idx, 1);
        removedMode = modeId;
        this.io.to(`user:${userId}`).emit('queue:status', {
          inQueue: false,
          modeId: null,
          waitingCount: 0,
          neededCount: 0,
        });
        this.broadcastQueueStatus(modeId);
      }
    }
    return removedMode;
  }

  broadcastQueueStatus(modeId) {
    const mode = MODES[modeId];
    const queue = this.queues.get(modeId) || [];
    for (const entry of queue) {
      this.io.to(`user:${entry.user.id}`).emit('queue:status', {
        inQueue: true,
        modeId,
        modeName: mode.n,
        waitingCount: queue.length,
        neededCount: mode.minPlayers,
      });
    }
  }

  tryFormMatches(modeId) {
    const mode = MODES[modeId];
    const queue = this.queues.get(modeId);
    if (!queue || queue.length < mode.minPlayers) return;

    // For Ranked, sort by RP so similarly ranked players are paired first
    if (mode.isRanked) {
      queue.sort((a, b) => (a.user.rp || 0) - (b.user.rp || 0));
    }

    const batchSize = Math.min(mode.maxPlayers, queue.length);
    const selected = queue.splice(0, batchSize);
    const [lead, ...rest] = selected;

    const room = this.roomManager.createRoom({
      owner: lead.user,
      modeId: mode.id,
      mapId: lead.user.preferredMapId || 0,
      isPrivate: false,
    });

    for (const entry of rest) {
      this.roomManager.joinRoom({ user: entry.user, room });
    }

    for (const entry of selected) {
      this.io.to(`user:${entry.user.id}`).emit('queue:status', {
        inQueue: false,
        modeId,
        matched: true,
        roomId: room.id,
      });
      this.io.in(`user:${entry.user.id}`).socketsJoin(`room:${room.id}`);
    }

    const state = this.roomManager.serializeRoom(room);
    this.io.to(`room:${room.id}`).emit('room:state', state);

    // Start immediately when match is formed via matchmaking
    this.roomManager.startMatch(room.id);
    this.broadcastQueueStatus(modeId);
  }
}

module.exports = { Matchmaker };
