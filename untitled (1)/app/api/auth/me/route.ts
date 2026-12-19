import { NextResponse } from 'next/server';
import { buildBffResponse, callAuthenticatedBackend } from '@/lib/api/backend';

export async function GET() {
  const result = await callAuthenticatedBackend('/api/profile/me');
  if (!result.ok && result.status === 401) {
    const res = NextResponse.json({ user: null }, { status: 200 });
    return res;
  }
  return buildBffResponse(result);
}
