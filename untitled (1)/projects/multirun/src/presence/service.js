'use strict';

const { getPrisma } = require('../database/prisma');
const { getFriendUserIds } = require('../friends/service');

class PresenceService {
  constructor(io) {
    this.io = io;
    this.connections = new Map(); // userId -> Set<socketId>
    this.statuses = new Map(); // userId -> { status, currentRoomId }
  }

  async registerConnection(userId, socketId) {
    let set = this.connections.get(userId);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set();
      this.connections.set(userId, set);
    }
    set.add(socketId);
    if (wasOffline) {
      await this.setStatus(userId, 'online', null);
    }
  }

  async unregisterConnection(userId, socketId) {
    const set = this.connections.get(userId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) {
      this.connections.delete(userId);
      await this.setStatus(userId, 'offline', null);
    }
  }

  isOnline(userId) {
    const set = this.connections.get(userId);
    return Boolean(set && set.size > 0);
  }

  getOnlineCount() {
    return this.connections.size;
  }

  async setStatus(userId, status, currentRoomId = null) {
    this.statuses.set(userId, { status, currentRoomId });
    try {
      const prisma = getPrisma();
      await prisma.playerPresence.upsert({
        where: { userId },
        create: { userId, status, currentRoomId, lastSeenAt: new Date() },
        update: { status, currentRoomId, lastSeenAt: new Date() },
      });
    } catch (err) {
      console.error('[Trailmates Presence] DB update failed:', err.message);
    }

    try {
      const friendIds = await getFriendUserIds(userId);
      const payload = { userId, status, currentRoomId };
      for (const fid of friendIds) {
        this.io.to(`user:${fid}`).emit('friend:presenceChanged', payload);
      }
    } catch (err) {
      console.error('[Trailmates Presence] Friend broadcast failed:', err.message);
    }
  }
}

module.exports = { PresenceService };
