'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { config } = require('../config/env');

// Short-lived, single-use in-memory ticket store for Socket.IO connection handshakes.
// Tickets expire in 30s and are atomically consumed on first use.
const socketTickets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of socketTickets.entries()) {
    if (entry.expiresAt <= now) socketTickets.delete(key);
  }
}, 30_000).unref();

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      typ: 'access',
    },
    config.jwtAccessSecret,
    { expiresIn: config.accessTokenTtlSec },
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, config.jwtAccessSecret);
  if (!payload || payload.typ !== 'access' || typeof payload.sub !== 'string') {
    throw new Error('Invalid access token');
  }
  return payload;
}

function issueSocketTicket(user) {
  const ticket = generateOpaqueToken(24);
  const ticketHash = hashToken(ticket);
  socketTickets.set(ticketHash, {
    userId: user.id,
    username: user.username,
    expiresAt: Date.now() + config.socketTicketTtlMs,
  });
  return {
    ticket,
    expiresInMs: config.socketTicketTtlMs,
  };
}

function consumeSocketTicket(ticket) {
  if (!ticket || typeof ticket !== 'string' || ticket.length > 200) return null;
  const ticketHash = hashToken(ticket);
  const entry = socketTickets.get(ticketHash);
  if (!entry) return null;
  socketTickets.delete(ticketHash); // single-use
  if (entry.expiresAt <= Date.now()) return null;
  return { userId: entry.userId, username: entry.username };
}

module.exports = {
  hashToken,
  generateOpaqueToken,
  signAccessToken,
  verifyAccessToken,
  issueSocketTicket,
  consumeSocketTicket,
};
