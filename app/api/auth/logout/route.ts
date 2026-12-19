import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, getSessionFromCookies } from '@/lib/auth/session';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const session = await getSessionFromCookies();
  if (session?.sessionToken) {
    await callMultiplayerBackend('/api/auth/logout', {
      method: 'POST',
      sessionToken: session.sessionToken,
      body: { sessionToken: session.sessionToken },
    });
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
