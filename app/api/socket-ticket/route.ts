import { NextRequest, NextResponse } from 'next/server';
import { buildBffResponse, callAuthenticatedBackend, rejectCrossOrigin } from '@/lib/api/backend';

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const result = await callAuthenticatedBackend<{ ticket?: string; expiresInMs?: number }>(
    '/api/socket-ticket',
    { method: 'POST' },
  );
  if (!result.ok) {
    return buildBffResponse(result);
  }
  const res = NextResponse.json({
    ...result.data,
    serverUrl:
      process.env.NEXT_PUBLIC_MULTIPLAYER_SERVER_URL || 'https://host-axrz.go.altare.global',
  });
  return res;
}
