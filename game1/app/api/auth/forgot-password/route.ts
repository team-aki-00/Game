import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  const result = await callMultiplayerBackend('/api/auth/forgot-password', {
    method: 'POST',
    body: parsed.data,
  });
  return NextResponse.json(result.data, { status: result.status });
}
