import { NextRequest, NextResponse } from 'next/server';
import {
  buildBffResponse,
  callAuthenticatedBackend,
  rejectCrossOrigin,
} from '@/lib/api/backend';

// Strict allowlist prevents SSRF / open proxy abuse.
const ALLOWED_PREFIXES = [
  'profile/',
  'players/',
  'shop/',
  'daily/',
  'achievements/',
  'friends',
  'rooms',
  'leaderboard',
  'chat/dm/',
  'reports',
];

function isAllowedPath(segments: string[]): string | null {
  if (!segments.length) return null;
  if (segments.some((s) => s === '..' || s === '.' || s.includes('\\'))) return null;
  const joined = segments.join('/');
  const allowed = ALLOWED_PREFIXES.some(
    (prefix) => joined === prefix || joined.startsWith(prefix),
  );
  if (!allowed) return null;
  return `/api/${joined}`;
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const { path } = await ctx.params;
  const targetPath = isAllowedPath(path);
  if (!targetPath) {
    return NextResponse.json({ error: 'Endpoint not allowed.' }, { status: 403 });
  }

  const query = req.nextUrl.search || '';
  const body =
    req.method === 'GET' || req.method === 'DELETE'
      ? undefined
      : await req.json().catch(() => undefined);

  const result = await callAuthenticatedBackend(`${targetPath}${query}`, {
    method: req.method,
    body,
  });
  return buildBffResponse(result);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
