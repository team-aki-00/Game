import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie } from '@/lib/auth/session';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z
  .object({
    username: z.string().trim().min(3).max(16).regex(/^[a-zA-Z0-9_]+$/),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(1),
    acceptTerms: z.literal(true),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid registration details.' },
      { status: 400 },
    );
  }

  const result = await callMultiplayerBackend<{
    user?: { id: string; username: string };
    sessionToken?: string;
    error?: string;
  }>('/api/auth/register', { method: 'POST', body: parsed.data });

  if (!result.ok || !result.data.sessionToken || !result.data.user) {
    return NextResponse.json(
      { error: result.data?.error || 'Could not create account.' },
      { status: result.status },
    );
  }

  const res = NextResponse.json({ user: result.data.user }, { status: 201 });
  attachSessionCookie(res, {
    sessionToken: result.data.sessionToken,
    userId: result.data.user.id,
    username: result.data.user.username,
    updatedAt: Date.now(),
  });
  return res;
}
