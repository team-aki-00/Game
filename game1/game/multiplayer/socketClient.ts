'use client';

import { io, type Socket } from 'socket.io-client';
import { clientApiFetch } from '@/lib/api/client';

export type SocketConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export async function connectAuthenticatedSocket(): Promise<{
  socket: Socket;
  serverUrl: string;
}> {
  const ticketRes = await clientApiFetch<{
    ticket?: string;
    serverUrl?: string;
    error?: string;
  }>('/api/socket-ticket', { method: 'POST' });

  if (!ticketRes.ok || !ticketRes.data.ticket) {
    throw new Error(
      ticketRes.data?.error || 'Could not obtain a multiplayer session ticket.',
    );
  }

  const serverUrl =
    ticketRes.data.serverUrl ||
    process.env.NEXT_PUBLIC_MULTIPLAYER_SERVER_URL ||
    'https://host-axrz.go.altare.global';

  const socket = io(serverUrl, {
    auth: { ticket: ticketRes.data.ticket },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1200,
    reconnectionDelayMax: 6000,
    timeout: 10000,
  });

  return { socket, serverUrl };
}
