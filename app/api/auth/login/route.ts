import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie } from '@/lib/auth/session';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.').max(254),
  password: z.string().min(1, 'Password is required.').max(128),
  rememberSession: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter your email or username and password.' },
      { status: 400 },
    );
  }

  const result = await callMultiplayerBackend<{
    user?: { id: string; username: string };
    sessionToken?: string;
    error?: string;
  }>('/api/auth/login', { method: 'POST', body: parsed.data });

  if (!result.ok || !result.data.sessionToken || !result.data.user) {
    return NextResponse.json(
      { error: result.data?.error || 'Invalid email/username or password.' },
      { status: result.status },
    );
  }

  const res = NextResponse.json({ user: result.data.user });
  attachSessionCookie(res, {
    sessionToken: result.data.sessionToken,
    userId: result.data.user.id,
    username: result.data.user.username,
    updatedAt: Date.now(),
  });
  return res;
}
