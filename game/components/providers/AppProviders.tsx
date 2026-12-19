'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { clientApiFetch } from '@/lib/api/client';
import {
  connectAuthenticatedSocket,
  type SocketConnectionState,
} from '@/game/multiplayer/socketClient';
import type {
  ChatMessage,
  GameInvitation,
  GameSnapshot,
  MatchResultSummary,
  PresenceStatus,
  RoomState,
  UserProfile,
} from '@/game/shared/types';

export interface QueueState {
  inQueue: boolean;
  modeId: number | null;
  modeName?: string;
  waitingCount: number;
  neededCount: number;
  matched?: boolean;
  roomId?: string;
}

export interface ServerHealthState {
  checked: boolean;
  reachable: boolean;
  serverUrl: string;
  onlinePlayers: number | null;
  activeRooms: number | null;
  error: string | null;
}

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  refreshUser: () => Promise<void>;
  setUser: (u: UserProfile | null) => void;
  logout: () => Promise<void>;

  socket: Socket | null;
  connectionState: SocketConnectionState;
  connectionError: string | null;
  onlineCount: number;
  reconnectSocket: () => Promise<void>;

  health: ServerHealthState;
  refreshHealth: () => Promise<void>;

  room: RoomState | null;
  setRoom: (r: RoomState | null) => void;
  queue: QueueState;
  snapshot: GameSnapshot | null;
  lastMatchResult: MatchResultSummary | null;
  clearMatchResult: () => void;

  invitations: GameInvitation[];
  dismissInvitation: (id: string) => void;
  lobbyMessages: ChatMessage[];
  roomMessages: ChatMessage[];
  matchMessages: ChatMessage[];
  dmEvents: ChatMessage[];
  presenceUpdates: Record<string, PresenceStatus>;
  friendEventSeq: number;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const [connectionState, setConnectionState] = useState<SocketConnectionState>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);

  const [health, setHealth] = useState<ServerHealthState>({
    checked: false,
    reachable: false,
    serverUrl:
      process.env.NEXT_PUBLIC_MULTIPLAYER_SERVER_URL || 'https://host-axrz.go.altare.global',
    onlinePlayers: null,
    activeRooms: null,
    error: null,
  });

  const [room, setRoom] = useState<RoomState | null>(null);
  const [queue, setQueue] = useState<QueueState>({
    inQueue: false,
    modeId: null,
    waitingCount: 0,
    neededCount: 0,
  });
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [lastMatchResult, setLastMatchResult] = useState<MatchResultSummary | null>(null);

  const [invitations, setInvitations] = useState<GameInvitation[]>([]);
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>([]);
  const [matchMessages, setMatchMessages] = useState<ChatMessage[]>([]);
  const [dmEvents, setDmEvents] = useState<ChatMessage[]>([]);
  const [presenceUpdates, setPresenceUpdates] = useState<Record<string, PresenceStatus>>({});
  const [friendEventSeq, setFriendEventSeq] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const refreshHealth = useCallback(async () => {
    const res = await clientApiFetch<{
      reachable: boolean;
      serverUrl: string;
      onlinePlayers: number | null;
      activeRooms: number | null;
      error: string | null;
    }>('/api/health');
    if (res.ok) {
      setHealth({
        checked: true,
        reachable: res.data.reachable,
        serverUrl: res.data.serverUrl,
        onlinePlayers: res.data.onlinePlayers,
        activeRooms: res.data.activeRooms,
        error: res.data.error,
      });
    } else {
      setHealth((prev) => ({
        ...prev,
        checked: true,
        reachable: false,
        error: 'Could not check server status.',
      }));
    }
  }, []);

  const refreshUser = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    const res = await clientApiFetch<{ user?: UserProfile | null; error?: string }>('/api/auth/me');
    if (res.ok) {
      setUser(res.data.user ?? null);
    } else {
      setUser(null);
      setAuthError(res.data?.error || 'Could not reach the authentication server.');
    }
    setAuthLoading(false);
  }, []);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocketState(null);
    }
    setConnectionState('disconnected');
  }, []);

  const connectSocket = useCallback(async () => {
    if (!user) return;
    disconnectSocket();
    setConnectionState('connecting');
    setConnectionError(null);
    try {
      const { socket } = await connectAuthenticatedSocket();
      socketRef.current = socket;
      setSocketState(socket);

      socket.on('connect', () => {
        setConnectionState('connected');
        setConnectionError(null);
      });
      socket.on('disconnect', (reason) => {
        if (reason === 'io client disconnect') {
          setConnectionState('disconnected');
        } else {
          setConnectionState('reconnecting');
        }
      });
      socket.on('connect_error', (err) => {
        setConnectionState('error');
        setConnectionError(err.message || 'Multiplayer connection lost.');
      });
      socket.on('session:ready', (payload: {
        onlineCount?: number;
        room?: RoomState | null;
        snapshot?: GameSnapshot | null;
      }) => {
        setOnlineCount(payload.onlineCount ?? 0);
        if (payload.room) setRoom(payload.room);
        if (payload.snapshot) setSnapshot(payload.snapshot);
      });
      socket.on('queue:status', (state: QueueState) => setQueue(state));
      socket.on('room:state', (next: RoomState) => setRoom(next));
      socket.on('room:playerJoined', (p: { room: RoomState }) => setRoom(p.room));
      socket.on('room:playerLeft', (p: { room: RoomState }) => setRoom(p.room));
      socket.on('room:started', (next: RoomState) => {
        setRoom(next);
        setLastMatchResult(null);
      });
      socket.on('game:started', (payload: { room: RoomState; snapshot: GameSnapshot }) => {
        setRoom(payload.room);
        setSnapshot(payload.snapshot);
        setLastMatchResult(null);
      });
      socket.on('game:snapshot', (snap: GameSnapshot) => setSnapshot(snap));
      socket.on('game:ended', (summary: MatchResultSummary) => {
        setLastMatchResult(summary);
        setSnapshot(null);
        refreshUser();
      });
      socket.on('invite:received', (inv: GameInvitation) => {
        setInvitations((prev) => [inv, ...prev.filter((i) => i.id !== inv.id)]);
        showToast(`${inv.inviter.username} invited you to play!`);
      });
      socket.on('invite:expired', ({ id }: { id: string }) => {
        setInvitations((prev) => prev.filter((i) => i.id !== id));
      });
      socket.on('friend:presenceChanged', (p: { userId: string; status: PresenceStatus }) => {
        setPresenceUpdates((prev) => ({ ...prev, [p.userId]: p.status }));
        setFriendEventSeq((n) => n + 1);
      });
      socket.on('friend:requestReceived', () => {
        setFriendEventSeq((n) => n + 1);
        showToast('New friend request received!');
      });
      socket.on('friend:requestAccepted', () => {
        setFriendEventSeq((n) => n + 1);
        showToast('A friend accepted your request!');
      });
      socket.on('chat:message', (msg: ChatMessage) => {
        if (msg.scope === 'lobby') setLobbyMessages((prev) => [...prev.slice(-49), msg]);
        else if (msg.scope === 'room') setRoomMessages((prev) => [...prev.slice(-49), msg]);
        else if (msg.scope === 'match') setMatchMessages((prev) => [...prev.slice(-19), msg]);
        else if (msg.scope === 'dm') setDmEvents((prev) => [...prev.slice(-99), msg]);
      });
    } catch (err) {
      setConnectionState('error');
      setConnectionError(err instanceof Error ? err.message : 'Unable to connect.');
    }
  }, [user, disconnectSocket, refreshUser, showToast]);

  const logout = useCallback(async () => {
    disconnectSocket();
    await clientApiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setRoom(null);
    setSnapshot(null);
    setLastMatchResult(null);
    setQueue({ inQueue: false, modeId: null, waitingCount: 0, neededCount: 0 });
  }, [disconnectSocket]);

  const dismissInvitation = useCallback((id: string) => {
    setInvitations((prev) => prev.filter((i) => i.id !== id));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      await Promise.all([
        (async () => {
          const res = await clientApiFetch<{
            reachable: boolean;
            serverUrl: string;
            onlinePlayers: number | null;
            activeRooms: number | null;
            error: string | null;
          }>('/api/health');
          if (cancelled) return;
          if (res.ok) {
            setHealth({
              checked: true,
              reachable: res.data.reachable,
              serverUrl: res.data.serverUrl,
              onlinePlayers: res.data.onlinePlayers,
              activeRooms: res.data.activeRooms,
              error: res.data.error,
            });
          } else {
            setHealth((prev) => ({
              ...prev,
              checked: true,
              reachable: false,
              error: 'Could not check server status.',
            }));
          }
        })(),
        (async () => {
          const res = await clientApiFetch<{ user?: UserProfile | null; error?: string }>('/api/auth/me');
          if (cancelled) return;
          if (res.ok) {
            setUser(res.data.user ?? null);
            setAuthError(null);
          } else {
            setUser(null);
            setAuthError(res.data?.error || 'Could not reach the authentication server.');
          }
          setAuthLoading(false);
        })(),
      ]);
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const userId = user?.id;
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (userId) {
        void connectSocket();
      } else {
        disconnectSocket();
      }
    });
    return () => {
      cancelled = true;
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        authError,
        refreshUser,
        setUser,
        logout,
        socket: socketState,
        connectionState,
        connectionError,
        onlineCount,
        reconnectSocket: connectSocket,
        health,
        refreshHealth,
        room,
        setRoom,
        queue,
        snapshot,
        lastMatchResult,
        clearMatchResult: () => setLastMatchResult(null),
        invitations,
        dismissInvitation,
        lobbyMessages,
        roomMessages,
        matchMessages,
        dmEvents,
        presenceUpdates,
        friendEventSeq,
        toastMessage,
        showToast,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl border-[3px] border-[#1d2340] bg-[#ffc928] text-[#1d2340] font-display text-base shadow-[0_4px_0_#1d2340]"
        >
          {toastMessage}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProviders');
  return ctx;
}
