import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie } from '@/lib/auth/session';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
  rememberSession: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid email and password.' },
      { status: 400 },
    );
  }

  const result = await callMultiplayerBackend<{
    user?: { id: string; username: string };
    accessToken?: string;
    refreshToken?: string;
    error?: string;
  }>('/api/auth/login', { method: 'POST', body: parsed.data });

  if (!result.ok || !result.data.accessToken || !result.data.refreshToken || !result.data.user) {
    return NextResponse.json(
      { error: result.data?.error || 'Invalid email or password.' },
      { status: result.status },
    );
  }

  const res = NextResponse.json({ user: result.data.user });
  attachSessionCookie(res, {
    accessToken: result.data.accessToken,
    refreshToken: result.data.refreshToken,
    userId: result.data.user.id,
    username: result.data.user.username,
    updatedAt: Date.now(),
  });
  return res;
}
