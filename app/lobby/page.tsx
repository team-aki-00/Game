'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Copy,
  Crown,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { useApp } from '@/components/providers/AppProviders';
import {
  MAPS,
  MODE_DISPLAY_ORDER,
  MODES,
  type ModeId,
} from '@/game/shared/constants';
import { clientApiFetch } from '@/lib/api/client';
import type { FriendRecord, RoomState } from '@/game/shared/types';

function LobbyContent() {
  const router = useRouter();
  const params = useSearchParams();
  const {
    user,
    socket,
    connectionState,
    room,
    setRoom,
    queue,
    snapshot,
    lobbyMessages,
    roomMessages,
    presenceUpdates,
    showToast,
  } = useApp();

  const initialMode = Number(params.get('mode'));
  const initialMap = Number(params.get('map'));

  const [selectedMode, setSelectedMode] = useState<ModeId>(
    Number.isInteger(initialMode) && initialMode >= 0 && initialMode <= 5
      ? (initialMode as ModeId)
      : 3,
  );
  const [selectedMap, setSelectedMap] = useState<number>(
    Number.isInteger(initialMap) && initialMap >= 0 && initialMap < MAPS.length ? initialMap : 0,
  );
  const [isPrivate, setIsPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<RoomState[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [chatScope, setChatScope] = useState<'lobby' | 'room'>('lobby');
  const [chatText, setChatText] = useState('');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);

  // Auto-enter match when room starts or active snapshot arrives
  useEffect(() => {
    if (room?.status === 'playing' || snapshot) {
      router.push('/play');
    }
  }, [room?.status, snapshot, router]);

  const loadPublicRooms = useCallback(async () => {
    setRoomsLoading(true);
    const res = await clientApiFetch<{ rooms?: RoomState[] }>('/api/proxy/rooms');
    if (res.ok && res.data.rooms) {
      setPublicRooms(res.data.rooms);
    }
    setRoomsLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchRooms = async () => {
      const res = await clientApiFetch<{ rooms?: RoomState[] }>('/api/proxy/rooms');
      if (!cancelled && res.ok && res.data.rooms) {
        setPublicRooms(res.data.rooms);
      }
    };
    void fetchRooms();
    const timer = setInterval(() => void fetchRooms(), 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const loadFriendsForInvite = async () => {
    setInviteOpen(true);
    setFriendsLoading(true);
    const res = await clientApiFetch<{ friends?: FriendRecord[] }>('/api/proxy/friends');
    if (res.ok && res.data.friends) setFriends(res.data.friends);
    setFriendsLoading(false);
  };

  const ensureSocket = () => {
    if (!socket || connectionState !== 'connected') {
      setError('Not connected to the multiplayer server yet. Please wait for reconnection.');
      return false;
    }
    return true;
  };

  const handleQueueToggle = () => {
    setError(null);
    if (!ensureSocket() || !socket) return;
    if (queue.inQueue) {
      setBusyAction('queue');
      socket.emit('queue:leave', {}, () => setBusyAction(null));
    } else {
      setBusyAction('queue');
      socket.emit('queue:join', { modeId: selectedMode }, (ack: { ok?: boolean; error?: string }) => {
        setBusyAction(null);
        if (!ack?.ok) setError(ack?.error || 'Could not join matchmaking queue.');
      });
    }
  };

  const handleCreateRoom = () => {
    setError(null);
    if (!ensureSocket() || !socket) return;
    setBusyAction('create');
    socket.emit(
      'room:create',
      { modeId: selectedMode, mapId: selectedMap, isPrivate },
      (ack: { ok?: boolean; room?: RoomState; error?: string }) => {
        setBusyAction(null);
        if (!ack?.ok) setError(ack?.error || 'Could not create room.');
        else if (ack.room) {
          setRoom(ack.room);
          setChatScope('room');
        }
      },
    );
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ensureSocket() || !socket) return;
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setError('Enter a valid room code.');
      return;
    }
    setBusyAction('join');
    socket.emit('room:join', { code }, (ack: { ok?: boolean; room?: RoomState; error?: string }) => {
      setBusyAction(null);
      if (!ack?.ok) setError(ack?.error || 'Room not found.');
      else if (ack.room) {
        setRoom(ack.room);
        setChatScope('room');
        setJoinCode('');
      }
    });
  };

  const handleJoinPublic = (roomId: string) => {
    setError(null);
    if (!ensureSocket() || !socket) return;
    setBusyAction(`join-${roomId}`);
    socket.emit(
      'room:join',
      { roomId },
      (ack: { ok?: boolean; room?: RoomState; error?: string }) => {
        setBusyAction(null);
        if (!ack?.ok) setError(ack?.error || 'Could not join room.');
        else if (ack.room) {
          setRoom(ack.room);
          setChatScope('room');
        }
      },
    );
  };

  const handleLeaveRoom = () => {
    if (!socket) return;
    socket.emit('room:leave', {}, () => {
      setRoom(null);
      setChatScope('lobby');
      loadPublicRooms();
    });
  };

  const handleUpdateRoomConfig = (patch: { modeId?: number; mapId?: number; isPrivate?: boolean }) => {
    if (!socket || !room) return;
    socket.emit('room:config', patch, (ack: { ok?: boolean; error?: string }) => {
      if (!ack?.ok) setError(ack?.error || 'Could not update room.');
    });
  };

  const handleStartMatch = () => {
    setError(null);
    if (!ensureSocket() || !socket) return;
    setBusyAction('start');
    socket.emit('room:start', {}, (ack: { ok?: boolean; error?: string }) => {
      setBusyAction(null);
      if (!ack?.ok) setError(ack?.error || 'Could not start match.');
    });
  };

  const handleInviteFriend = (inviteeId: string, username: string) => {
    if (!socket) return;
    socket.emit(
      'room:invite',
      { inviteeId },
      (ack: { ok?: boolean; error?: string }) => {
        if (ack?.ok) showToast(`Invited ${username}!`);
        else setError(ack?.error || 'Could not send invitation.');
      },
    );
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const body = chatText.trim();
    if (!body || !ensureSocket() || !socket) return;
    socket.emit(
      'chat:message',
      { scope: chatScope, body },
      (ack: { ok?: boolean; error?: string }) => {
        if (ack?.ok) setChatText('');
        else setError(ack?.error || 'Message failed to send.');
      },
    );
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      showToast(`Copied room code ${room.code}`);
    } catch {
      showToast(`Room code: ${room.code}`);
    }
  };

  const activeMessages = chatScope === 'room' && room ? roomMessages : lobbyMessages;
  const isOwner = Boolean(room && user && room.ownerId === user.id);
  const roomMode = room ? MODES[room.modeId] : null;

  return (
    <AppShell mapId={room ? room.mapId : selectedMap}>
      <div className="space-y-6 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tm-logo inline-block leading-none">
              Online Lobby
            </h1>
            <p className="text-sm font-bold text-[#d9defa] mt-1">
              Queue for real-player matchmaking or create a custom room with friends.
            </p>
          </div>
          {!room && (
            <button
              type="button"
              onClick={loadPublicRooms}
              className="tm-btn tm-btn-cream px-4 py-2 text-sm"
            >
              <RefreshCw className={`w-4 h-4 ${roomsLoading ? 'animate-spin' : ''}`} />
              Refresh Rooms
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-[3px] border-[#b42318] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main left column: Active Room OR Queue + Room Browser */}
          <div className="lg:col-span-2 space-y-6">
            {room ? (
              <section className="tm-card p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-2xl">
                        {roomMode?.n ?? 'Room'}
                      </span>
                      {room.isPrivate && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-lg bg-[#1d2340] text-[#fff6df]">
                          <Lock className="w-3 h-3" /> Private
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-extrabold opacity-75">
                      {MAPS[room.mapId]?.n} · {room.players.length}/{room.maxPlayers} players
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="tm-btn tm-btn-sun px-3 py-1.5 text-sm tabular-nums"
                      title="Copy room code"
                    >
                      <Copy className="w-4 h-4" />
                      {room.code}
                    </button>
                    <button
                      type="button"
                      onClick={loadFriendsForInvite}
                      className="tm-btn tm-btn-sky px-3 py-1.5 text-sm"
                    >
                      <UserPlus className="w-4 h-4" />
                      Invite
                    </button>
                    <button
                      type="button"
                      onClick={handleLeaveRoom}
                      className="tm-btn tm-btn-cream px-3 py-1.5 text-sm"
                    >
                      Leave
                    </button>
                  </div>
                </div>

                {isOwner && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl border-2 border-[#1d2340]/20 bg-black/5">
                    <label className="text-xs font-extrabold">
                      <span className="block mb-1">Mode</span>
                      <select
                        value={room.modeId}
                        onChange={(e) => handleUpdateRoomConfig({ modeId: Number(e.target.value) })}
                        className="tm-input py-2 text-sm"
                      >
                        {MODES.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-extrabold">
                      <span className="block mb-1">Map</span>
                      <select
                        value={room.mapId}
                        onChange={(e) => handleUpdateRoomConfig({ mapId: Number(e.target.value) })}
                        className="tm-input py-2 text-sm"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-end pb-2 gap-2 text-xs font-extrabold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={room.isPrivate}
                        onChange={(e) => handleUpdateRoomConfig({ isPrivate: e.target.checked })}
                        className="w-4 h-4 accent-[#3ddc97]"
                      />
                      Private room
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl border-[3px] border-[#1d2340] bg-white/70 dark:bg-[#1d2340]/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <HeroPreview skinId={p.equippedSkin} size={46} />
                        <div className="min-w-0">
                          <div className="font-display text-base flex items-center gap-1.5 truncate">
                            {p.username}
                            {p.isOwner && <Crown className="w-4 h-4 text-[#d99a12] shrink-0" />}
                          </div>
                          <div className="text-xs font-extrabold opacity-75 tabular-nums">
                            LV {p.level} · {p.tier} ({p.rp} RP)
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0 text-[11px] font-extrabold">
                        {p.team >= 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-md border border-[#1d2340] text-[#1d2340] ${
                              p.team === 0 ? 'bg-[#ff8a78]' : 'bg-[#7fd8ff]'
                            }`}
                          >
                            {p.team === 0 ? 'Red' : 'Blue'}
                          </span>
                        )}
                        <span className={p.connected ? 'text-[#2fae7c]' : 'text-[#b42318]'}>
                          {p.connected ? 'Connected' : 'Reconnecting'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {isOwner ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={
                        busyAction === 'start' ||
                        (roomMode ? room.players.length < roomMode.minPlayers : false)
                      }
                      onClick={handleStartMatch}
                      className="tm-btn tm-btn-mint w-full py-3.5 text-xl"
                    >
                      {busyAction === 'start' ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Play className="w-5 h-5" />
                      )}
                      Start Online Match
                    </button>
                    {roomMode && room.players.length < roomMode.minPlayers && (
                      <p className="text-xs font-extrabold text-center opacity-75">
                        Waiting for at least {roomMode.minPlayers} real players to start{' '}
                        {roomMode.n}. Bots are disabled.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm font-extrabold text-center opacity-80">
                    Waiting for the room host to start the match...
                  </p>
                )}
              </section>
            ) : (
              <>
                {/* Matchmaking Queue Card */}
                <section className="tm-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-2xl">Matchmaking Queue</h2>
                    <span className="text-xs font-extrabold opacity-75">Real players only</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {MODE_DISPLAY_ORDER.map((modeId) => {
                      const m = MODES[modeId];
                      const active = selectedMode === modeId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={queue.inQueue}
                          onClick={() => setSelectedMode(modeId)}
                          className={`p-3 rounded-2xl border-[3px] border-[#1d2340] text-left transition-colors ${
                            active
                              ? 'bg-[#ffc928] text-[#1d2340]'
                              : 'bg-white/60 dark:bg-[#1d2340]/40 hover:bg-[#fff0be] hover:text-[#1d2340]'
                          } disabled:opacity-60`}
                        >
                          <div className="font-display text-base leading-tight">{m.n}</div>
                          <div className="text-[11px] font-extrabold opacity-75 tabular-nums">
                            Min {m.minPlayers} players
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {queue.inQueue ? (
                    <div className="p-4 rounded-2xl border-[3px] border-[#1d2340] bg-[#181c42] text-[#fff6df] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Loader2 className="w-5 h-5 animate-spin text-[#3ddc97] shrink-0" />
                        <div>
                          <div className="font-display text-lg">
                            Searching {MODES[queue.modeId ?? 0]?.n}...
                          </div>
                          <div className="text-xs font-extrabold text-[#d9defa] tabular-nums">
                            {queue.waitingCount} waiting · need {queue.neededCount} real players
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleQueueToggle}
                        className="tm-btn tm-btn-coral px-4 py-2 text-sm"
                      >
                        Cancel Queue
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction === 'queue'}
                      onClick={handleQueueToggle}
                      className="tm-btn tm-btn-mint w-full py-3.5 text-xl"
                    >
                      <Play className="w-5 h-5" />
                      Queue for {MODES[selectedMode].n}
                    </button>
                  )}
                </section>

                {/* Create / Join Custom Room */}
                <section className="tm-card p-5 space-y-4">
                  <h2 className="font-display text-2xl">Custom Rooms</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="text-xs font-extrabold">
                      <span className="block mb-1">Map</span>
                      <select
                        value={selectedMap}
                        onChange={(e) => setSelectedMap(Number(e.target.value))}
                        className="tm-input py-2 text-sm"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.n} {user && user.level < m.lv ? `(LV ${m.lv})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-end pb-2.5 gap-2 text-sm font-extrabold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPrivate}
                        onChange={(e) => setIsPrivate(e.target.checked)}
                        className="w-4 h-4 accent-[#3ddc97]"
                      />
                      Private (invite/code only)
                    </label>
                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={busyAction === 'create'}
                        onClick={handleCreateRoom}
                        className="tm-btn tm-btn-sun w-full py-2.5 text-base"
                      >
                        <Plus className="w-4 h-4" />
                        Create Room
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleJoinByCode}
                    className="flex gap-2.5 pt-3 border-t-2 border-dashed border-[#5d6385]/40"
                  >
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Enter 6-character room code"
                      maxLength={8}
                      aria-label="Room code"
                      className="tm-input uppercase tracking-widest tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'join'}
                      className="tm-btn tm-btn-sky px-5 py-2 text-base"
                    >
                      Join
                    </button>
                  </form>

                  {/* Public Room Browser */}
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider opacity-70">
                      Open Public Rooms ({publicRooms.length})
                    </div>
                    {publicRooms.length === 0 ? (
                      <p className="text-sm font-bold opacity-75 py-4 text-center rounded-2xl border-2 border-dashed border-[#5d6385]/35">
                        No open public rooms right now. Create one or join the queue above.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {publicRooms.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-3 p-3 rounded-2xl border-2 border-[#1d2340] bg-white/70 dark:bg-[#1d2340]/40"
                          >
                            <div className="min-w-0">
                              <div className="font-display text-base">
                                {MODES[r.modeId]?.n} · {MAPS[r.mapId]?.n}
                              </div>
                              <div className="text-xs font-extrabold opacity-75 tabular-nums">
                                Code {r.code} · {r.players.length}/{r.maxPlayers} players
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction === `join-${r.id}`}
                              onClick={() => handleJoinPublic(r.id)}
                              className="tm-btn tm-btn-mint px-4 py-1.5 text-sm"
                            >
                              Join
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>

          {/* Right column: Live Lobby / Room Chat */}
          <section className="tm-card p-4 flex flex-col h-[500px]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-[#1d2340]/15">
              <div className="flex items-center gap-2 font-display text-lg">
                <MessageSquare className="w-5 h-5" />
                Chat
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setChatScope('lobby')}
                  className={`px-3 py-1 rounded-xl text-xs font-extrabold border-2 border-[#1d2340] ${
                    chatScope === 'lobby' ? 'bg-[#ffc928] text-[#1d2340]' : 'opacity-70'
                  }`}
                >
                  Lobby
                </button>
                {room && (
                  <button
                    type="button"
                    onClick={() => setChatScope('room')}
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold border-2 border-[#1d2340] ${
                      chatScope === 'room' ? 'bg-[#3ddc97] text-[#1d2340]' : 'opacity-70'
                    }`}
                  >
                    Room
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5 pr-1">
              {activeMessages.length === 0 ? (
                <p className="text-xs font-bold opacity-65 text-center py-8">
                  No messages yet. Say hello to other players!
                </p>
              ) : (
                activeMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="text-sm rounded-xl px-3 py-2 bg-black/5 dark:bg-white/10"
                  >
                    <span className="font-extrabold mr-1.5">{msg.senderUsername}:</span>
                    <span className="font-semibold break-words">{msg.body}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendChat} className="flex gap-2 pt-2 border-t-2 border-[#1d2340]/15">
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={240}
                placeholder={`Message ${chatScope}...`}
                aria-label="Chat message"
                className="tm-input py-2 text-sm"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="tm-btn tm-btn-mint px-3.5 py-2"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </div>

      {/* Invite Friends Modal */}
      {inviteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invite friends"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e1230]/80"
        >
          <div className="tm-card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl flex items-center gap-2">
                <Users className="w-5 h-5" />
                Invite Friends
              </h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                aria-label="Close invite modal"
                className="tm-btn tm-btn-cream w-9 h-9 p-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {friendsLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-sm font-extrabold">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading friends...
              </div>
            ) : friends.length === 0 ? (
              <p className="text-sm font-bold opacity-75 text-center py-6">
                No friends added yet. Visit the Friends page to add players!
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {friends.map((rec) => {
                  const status = presenceUpdates[rec.friend.id] ?? rec.friend.presence;
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-[#1d2340]/20"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <HeroPreview skinId={rec.friend.equippedSkin} size={38} />
                        <div className="min-w-0">
                          <div className="font-display text-sm truncate">{rec.friend.username}</div>
                          <div className="text-[11px] font-extrabold opacity-70 capitalize">
                            {status.replace('_', ' ')}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInviteFriend(rec.friend.id, rec.friend.username)}
                        className="tm-btn tm-btn-mint px-3 py-1 text-xs"
                      >
                        Invite
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function LobbyPage() {
  return (
    <AuthGuard title="Sign in to enter the online lobby">
      <Suspense
        fallback={
          <AppShell>
            <div className="min-h-[60vh] flex items-center justify-center">
              <div className="tm-card px-6 py-4 flex items-center gap-2 font-display text-lg">
                <Loader2 className="w-5 h-5 animate-spin" />
                Loading lobby...
              </div>
            </div>
          </AppShell>
        }
      >
        <LobbyContent />
      </Suspense>
    </AuthGuard>
  );
}
