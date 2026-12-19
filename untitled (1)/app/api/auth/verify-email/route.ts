import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { callMultiplayerBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z.object({ token: z.string().min(20).max(200) });

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid verification token.' }, { status: 400 });
  }
  const result = await callMultiplayerBackend('/api/auth/verify-email', {
    method: 'POST',
    body: parsed.data,
  });
  return NextResponse.json(result.data, { status: result.status });
}
