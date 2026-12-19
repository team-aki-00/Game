import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, getSessionFromCookies } from '@/lib/auth/session';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const session = await getSessionFromCookies();
  if (session?.refreshToken) {
    await callMultiplayerBackend('/api/auth/logout', {
      method: 'POST',
      body: { refreshToken: session.refreshToken },
    });
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
