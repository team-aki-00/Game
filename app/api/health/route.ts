import { NextResponse } from 'next/server';
import { callMultiplayerBackend } from '@/lib/api/backend';
import { getMultiplayerBackendUrl } from '@/lib/auth/session';

export async function GET() {
  const serverUrl = getMultiplayerBackendUrl();
  const res = await callMultiplayerBackend<{
    ok?: boolean;
    onlinePlayers?: number;
    activeRooms?: number;
    uptimeSec?: number;
    error?: string;
  }>('/health', { timeoutMs: 4000 });

  return NextResponse.json(
    {
      reachable: res.ok && Boolean(res.data?.ok),
      serverUrl,
      onlinePlayers: res.data?.onlinePlayers ?? null,
      activeRooms: res.data?.activeRooms ?? null,
      error: res.ok ? null : res.data?.error || 'Server unreachable',
    },
    { status: 200 },
  );
}
