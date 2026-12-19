import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'tm_session';
const ALGORITHM = 'aes-256-gcm';

// Ephemeral fallback strictly when env var is unset in local dev (never hardcoded secret).
let ephemeralKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const raw = process.env.BFF_SESSION_ENCRYPTION_SECRET;
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
  }
  return ephemeralKey;
}

export interface BffSessionData {
  sessionToken: string;
  userId: string;
  username: string;
  updatedAt: number;
}

export function encryptSession(data: BffSessionData): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = Buffer.from(JSON.stringify(data), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSession(cookieValue: string | undefined): BffSessionData | null {
  if (!cookieValue) return null;
  try {
    const parts = cookieValue.split('.');
    if (parts.length !== 3) return null;
    const [ivStr, tagStr, dataStr] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivStr, 'base64url');
    const authTag = Buffer.from(tagStr, 'base64url');
    const encrypted = Buffer.from(dataStr, 'base64url');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as BffSessionData;
    if (!parsed?.sessionToken || !parsed?.userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<BffSessionData | null> {
  const store = await cookies();
  return decryptSession(store.get(COOKIE_NAME)?.value);
}

export function attachSessionCookie(res: NextResponse, session: BffSessionData): void {
  const value = encryptSession(session);
  const maxAge = 14 * 24 * 60 * 60;
  const isProd = process.env.NODE_ENV === 'production';
  const flags = isProd
    ? `Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
  res.headers.append('Set-Cookie', `${COOKIE_NAME}=${value}; ${flags}`);
}

export function clearSessionCookie(res: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production';
  const flags = isProd
    ? 'Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
  res.headers.append('Set-Cookie', `${COOKIE_NAME}=; ${flags}`);
}

export function verifySameOriginMutation(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  const requestedWith = req.headers.get('x-requested-with');
  if (requestedWith === 'TrailmatesWeb') return true;
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  try {
    const originHost = new URL(origin).host;
    return Boolean(host && originHost === host);
  } catch {
    return false;
  }
}

export function getMultiplayerBackendUrl(): string {
  const configured =
    process.env.MULTIPLAYER_SERVER_URL ||
    process.env.NEXT_PUBLIC_MULTIPLAYER_SERVER_URL ||
    'https://host-axrz.go.altare.global';
  return configured.replace(/\/+$/, '');
}
