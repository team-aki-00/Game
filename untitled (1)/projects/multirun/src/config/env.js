'use strict';

const crypto = require('crypto');

const isProd = process.env.NODE_ENV === 'production';

// Generate ephemeral fallback secrets only when unset in non-production environments
// so no hardcoded secrets ever live in source code.
const runtimeAccessSecret =
  process.env.JWT_ACCESS_SECRET || crypto.randomBytes(48).toString('hex');
const runtimeRefreshSecret =
  process.env.JWT_REFRESH_SECRET || crypto.randomBytes(48).toString('hex');

if (isProd && (!process.env.JWT_ACCESS_SECRET || !process.env.JWT_REFRESH_SECRET)) {
  console.warn(
    '[Trailmates] WARNING: JWT_ACCESS_SECRET or JWT_REFRESH_SECRET is not set. Using ephemeral secrets; set them in your host environment for persistent sessions.',
  );
}

const rawOrigins = (process.env.CLIENT_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const defaultDevOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];

const allowedOrigins = rawOrigins.length > 0 ? rawOrigins : isProd ? [] : defaultDevOrigins;

const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  host: '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtAccessSecret: runtimeAccessSecret,
  jwtRefreshSecret: runtimeRefreshSecret,
  bffSharedSecret: process.env.BFF_SHARED_SECRET || '',
  allowedOrigins,
  appBaseUrl: (process.env.APP_BASE_URL || allowedOrigins[0] || 'http://localhost:3000').replace(
    /\/+$/,
    '',
  ),
  emailProviderApiKey: process.env.EMAIL_PROVIDER_API_KEY || '',
  emailFrom: process.env.EMAIL_FROM || 'noreply@trailmates.example',
  tickRate: Math.max(15, Math.min(30, Number(process.env.GAME_TICK_RATE || 25))),
  accessTokenTtlSec: 15 * 60, // 15 minutes
  refreshTokenTtlDays: 14,
  socketTicketTtlMs: 30 * 1000, // 30 seconds, single-use
  inviteTtlMs: 2 * 60 * 1000, // 2 minutes
};

function isOriginAllowed(origin) {
  if (!origin) return false;
  const clean = String(origin).replace(/\/+$/, '');
  if (config.allowedOrigins.length === 0) return false;
  return config.allowedOrigins.includes(clean);
}

module.exports = { config, isOriginAllowed };
