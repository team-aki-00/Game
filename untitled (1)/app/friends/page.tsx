'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Ban,
  Check,
  Flag,
  Loader2,
  MessageSquare,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { useApp } from '@/components/providers/AppProviders';
import { clientApiFetch } from '@/lib/api/client';
import type {
  ChatMessage,
  FriendRecord,
  FriendRequestRecord,
  PublicPlayerSummary,
  RoomState,
} from '@/game/shared/types';

function FriendsContent() {
  const router = useRouter();
  const {
    user,
    socket,
    room,
    setRoom,
    presenceUpdates,
    dmEvents,
    friendEventSeq,
    showToast,
  } = useApp();

  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestRecord[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestRecord[]>([]);
  const [blocked, setBlocked] = useState<PublicPlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicPlayerSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [dmTarget, setDmTarget] = useState<PublicPlayerSummary | null>(null);
  const [dmHistory, setDmHistory] = useState<ChatMessage[]>([]);
  const [dmLoading, setDmLoading] = useState(false);
  const [dmText, setDmText] = useState('');

  const [reportTarget, setReportTarget] = useState<PublicPlayerSummary | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or abusive chat');

  const loadFriends = useCallback(async () => {
    setLoading(true);
    const res = await clientApiFetch<{
      friends?: FriendRecord[];
      incoming?: FriendRequestRecord[];
      outgoing?: FriendRequestRecord[];
      blocked?: PublicPlayerSummary[];
      error?: string;
    }>('/api/proxy/friends');
    if (res.ok) {
      setFriends(res.data.friends ?? []);
      setIncoming(res.data.incoming ?? []);
      setOutgoing(res.data.outgoing ?? []);
      setBlocked(res.data.blocked ?? []);
    } else {
      setError(res.data?.error || 'Could not load friends list.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const res = await clientApiFetch<{
        friends?: FriendRecord[];
        incoming?: FriendRequestRecord[];
        outgoing?: FriendRequestRecord[];
        blocked?: PublicPlayerSummary[];
        error?: string;
      }>('/api/proxy/friends');
      if (cancelled) return;
      if (res.ok) {
        setFriends(res.data.friends ?? []);
        setIncoming(res.data.incoming ?? []);
        setOutgoing(res.data.outgoing ?? []);
        setBlocked(res.data.blocked ?? []);
      } else {
        setError(res.data?.error || 'Could not load friends list.');
      }
      setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [friendEventSeq]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setError('Enter at least 2 characters to search usernames.');
      return;
    }
    setError(null);
    setSearching(true);
    const res = await clientApiFetch<{ players?: PublicPlayerSummary[]; error?: string }>(
      `/api/proxy/friends/search?q=${encodeURIComponent(q)}`,
    );
    setSearching(false);
    if (res.ok) setSearchResults(res.data.players ?? []);
    else setError(res.data?.error || 'Search failed.');
  };

  const handleSendRequest = async (receiverId: string, username: string) => {
    const res = await clientApiFetch<{ ok?: boolean; error?: string }>('/api/proxy/friends/request', {
      method: 'POST',
      body: JSON.stringify({ receiverId }),
    });
    if (res.ok) {
      showToast(`Friend request sent to ${username}`);
      loadFriends();
      setSearchResults((prev) =>
        prev.map((p) => (p.id === receiverId ? { ...p, friendshipStatus: 'outgoing' } : p)),
      );
    } else {
      setError(res.data?.error || 'Could not send friend request.');
    }
  };

  const handleRespond = async (requestId: string, action: 'accept' | 'reject' | 'cancel') => {
    const res = await clientApiFetch<{ ok?: boolean; error?: string }>(
      `/api/proxy/friends/request/${requestId}/respond`,
      { method: 'POST', body: JSON.stringify({ action }) },
    );
    if (res.ok) {
      showToast(action === 'accept' ? 'Friend added!' : 'Request updated.');
      loadFriends();
    } else {
      setError(res.data?.error || 'Could not update friend request.');
    }
  };

  const handleRemoveFriend = async (friendId: string, username: string) => {
    const res = await clientApiFetch<{ ok?: boolean }>(`/api/proxy/friends/${friendId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast(`Removed ${username}`);
      loadFriends();
    }
  };

  const handleBlock = async (blockedId: string, username: string) => {
    const res = await clientApiFetch<{ ok?: boolean }>('/api/proxy/friends/block', {
      method: 'POST',
      body: JSON.stringify({ blockedId }),
    });
    if (res.ok) {
      showToast(`Blocked ${username}`);
      if (dmTarget?.id === blockedId) setDmTarget(null);
      loadFriends();
    }
  };

  const handleUnblock = async (blockedId: string, username: string) => {
    const res = await clientApiFetch<{ ok?: boolean }>('/api/proxy/friends/unblock', {
      method: 'POST',
      body: JSON.stringify({ blockedId }),
    });
    if (res.ok) {
      showToast(`Unblocked ${username}`);
      loadFriends();
    }
  };

  const handleInviteToRoom = (friendId: string, username: string) => {
    if (!socket || !room) {
      showToast('Create or join a room in the Lobby first.');
      return;
    }
    socket.emit('room:invite', { inviteeId: friendId }, (ack: { ok?: boolean; error?: string }) => {
      if (ack?.ok) showToast(`Invited ${username} to room ${room.code}`);
      else setError(ack?.error || 'Could not send invitation.');
    });
  };

  const handleJoinFriendRoom = (code: string) => {
    if (!socket) return;
    socket.emit('room:join', { code }, (ack: { ok?: boolean; room?: RoomState; error?: string }) => {
      if (ack?.ok && ack.room) {
        setRoom(ack.room);
        router.push('/lobby');
      } else {
        setError(ack?.error || 'Could not join room.');
      }
    });
  };

  const openDm = async (target: PublicPlayerSummary) => {
    setDmTarget(target);
    setDmLoading(true);
    const res = await clientApiFetch<{ messages?: ChatMessage[] }>(
      `/api/proxy/chat/dm/${target.id}`,
    );
    if (res.ok) setDmHistory(res.data.messages ?? []);
    setDmLoading(false);
  };

  const sendDm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !dmTarget || !dmText.trim()) return;
    socket.emit(
      'chat:message',
      { scope: 'dm', recipientId: dmTarget.id, body: dmText.trim() },
      (ack: { ok?: boolean; error?: string }) => {
        if (ack?.ok) setDmText('');
        else setError(ack?.error || 'Could not send message.');
      },
    );
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const res = await clientApiFetch<{ ok?: boolean; error?: string }>('/api/proxy/reports', {
      method: 'POST',
      body: JSON.stringify({
        reportedUserId: reportTarget.id,
        reason: reportReason.trim(),
      }),
    });
    if (res.ok) {
      showToast(`Report submitted for ${reportTarget.username}`);
      setReportTarget(null);
    } else {
      setError(res.data?.error || 'Could not submit report.');
    }
  };

  // Merge REST DM history with live socket DM events for current thread
  const mergedDms = dmTarget
    ? [
        ...dmHistory,
        ...dmEvents.filter(
          (m) =>
            !dmHistory.some((h) => h.id === m.id) &&
            ((m.senderId === user?.id && m.recipientId === dmTarget.id) ||
              (m.senderId === dmTarget.id && m.recipientId === user?.id)),
        ),
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-6 pb-10">
        <div>
          <h1 className="font-display text-4xl tm-logo inline-block leading-none">Friends</h1>
          <p className="text-sm font-bold text-[#d9defa] mt-1">
            Search players by username, see live presence, invite friends, and send direct messages.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-[3px] border-[#b42318] rounded-2xl px-4 py-3 flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Search Players */}
        <section className="tm-card p-5 space-y-4">
          <h2 className="font-display text-xl flex items-center gap-2">
            <Search className="w-5 h-5" />
            Find Players
          </h2>
          <form onSubmit={handleSearch} className="flex gap-2.5">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by username..."
              aria-label="Search username"
              className="tm-input"
            />
            <button type="submit" disabled={searching} className="tm-btn tm-btn-mint px-5 py-2">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {searchResults.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl border-2 border-[#1d2340] bg-white/70 dark:bg-[#1d2340]/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <HeroPreview skinId={p.equippedSkin} size={42} />
                    <div className="min-w-0">
                      <div className="font-display text-base truncate">{p.username}</div>
                      <div className="text-xs font-extrabold opacity-75 tabular-nums">
                        LV {p.level} · {p.tier}
                      </div>
                    </div>
                  </div>
                  {p.friendshipStatus === 'friends' ? (
                    <span className="text-xs font-extrabold text-[#2fae7c]">Friends</span>
                  ) : p.friendshipStatus === 'outgoing' ? (
                    <span className="text-xs font-extrabold opacity-65">Pending</span>
                  ) : p.friendshipStatus === 'blocked' ? (
                    <span className="text-xs font-extrabold text-[#b42318]">Blocked</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendRequest(p.id, p.username)}
                      className="tm-btn tm-btn-sun px-3 py-1 text-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pending Requests */}
        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {incoming.length > 0 && (
              <section className="tm-card p-5 space-y-3">
                <h2 className="font-display text-xl">Incoming Requests ({incoming.length})</h2>
                {incoming.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-[#1d2340]/25"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HeroPreview skinId={req.player.equippedSkin} size={38} />
                      <div className="min-w-0">
                        <div className="font-display text-sm truncate">{req.player.username}</div>
                        <div className="text-[11px] font-extrabold opacity-70 tabular-nums">
                          LV {req.player.level} · {req.player.tier}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRespond(req.id, 'accept')}
                        aria-label="Accept request"
                        className="tm-btn tm-btn-mint px-2.5 py-1 text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(req.id, 'reject')}
                        aria-label="Decline request"
                        className="tm-btn tm-btn-coral px-2.5 py-1 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {outgoing.length > 0 && (
              <section className="tm-card p-5 space-y-3">
                <h2 className="font-display text-xl">Sent Requests ({outgoing.length})</h2>
                {outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-[#1d2340]/25"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HeroPreview skinId={req.player.equippedSkin} size={38} />
                      <span className="font-display text-sm truncate">{req.player.username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRespond(req.id, 'cancel')}
                      className="tm-btn tm-btn-cream px-3 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        {/* Friends List */}
        <section className="tm-card p-5 space-y-4">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <Users className="w-5 h-5" />
            Your Friends ({friends.length})
          </h2>

          {loading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm font-extrabold">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading friends...
            </div>
          ) : friends.length === 0 ? (
            <p className="text-sm font-bold opacity-75 text-center py-6">
              You haven&apos;t added any friends yet. Search by username above!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {friends.map((rec) => {
                const status = presenceUpdates[rec.friend.id] ?? rec.friend.presence;
                const isOnline = status !== 'offline';
                return (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-2xl border-[3px] border-[#1d2340] bg-white/70 dark:bg-[#1d2340]/40 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <HeroPreview skinId={rec.friend.equippedSkin} size={46} />
                        <div className="min-w-0">
                          <div className="font-display text-lg truncate">{rec.friend.username}</div>
                          <div className="flex items-center gap-2 text-xs font-extrabold">
                            <span
                              className={`w-2.5 h-2.5 rounded-full border border-[#1d2340] ${
                                isOnline ? 'bg-[#3ddc97]' : 'bg-[#94a3b8]'
                              }`}
                            />
                            <span className="capitalize opacity-80">
                              {status.replace('_', ' ')}
                            </span>
                            <span className="opacity-65 tabular-nums">
                              · LV {rec.friend.level}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openDm(rec.friend)}
                        className="tm-btn tm-btn-sky px-3 py-1.5 text-xs"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat
                      </button>
                      {room && (
                        <button
                          type="button"
                          onClick={() => handleInviteToRoom(rec.friend.id, rec.friend.username)}
                          className="tm-btn tm-btn-mint px-3 py-1.5 text-xs"
                        >
                          Invite
                        </button>
                      )}
                      {rec.friend.currentRoomCode && (
                        <button
                          type="button"
                          onClick={() => handleJoinFriendRoom(rec.friend.currentRoomCode!)}
                          className="tm-btn tm-btn-sun px-3 py-1.5 text-xs"
                        >
                          Join {rec.friend.currentRoomCode}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveFriend(rec.friend.id, rec.friend.username)}
                        aria-label={`Remove ${rec.friend.username}`}
                        className="tm-btn tm-btn-cream px-2.5 py-1.5 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBlock(rec.friend.id, rec.friend.username)}
                        aria-label={`Block ${rec.friend.username}`}
                        className="tm-btn tm-btn-cream px-2.5 py-1.5 text-xs"
                      >
                        <Ban className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportTarget(rec.friend)}
                        aria-label={`Report ${rec.friend.username}`}
                        className="tm-btn tm-btn-cream px-2.5 py-1.5 text-xs"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Blocked Users */}
        {blocked.length > 0 && (
          <section className="tm-card p-5 space-y-3">
            <h2 className="font-display text-xl">Blocked Players ({blocked.length})</h2>
            <div className="space-y-2">
              {blocked.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-[#1d2340]/20"
                >
                  <span className="font-display text-sm">{b.username}</span>
                  <button
                    type="button"
                    onClick={() => handleUnblock(b.id, b.username)}
                    className="tm-btn tm-btn-cream px-3 py-1 text-xs"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Direct Message Modal */}
      {dmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Direct messages with ${dmTarget.username}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e1230]/80"
        >
          <div className="tm-card w-full max-w-md p-4 flex flex-col h-[500px]">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#1d2340]/15">
              <div className="flex items-center gap-2.5">
                <HeroPreview skinId={dmTarget.equippedSkin} size={38} />
                <div>
                  <h2 className="font-display text-xl leading-none">{dmTarget.username}</h2>
                  <span className="text-[11px] font-extrabold opacity-70">Direct Message</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDmTarget(null)}
                aria-label="Close chat"
                className="tm-btn tm-btn-cream w-9 h-9 p-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2">
              {dmLoading ? (
                <div className="py-6 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : mergedDms.length === 0 ? (
                <p className="text-xs font-bold opacity-65 text-center py-8">
                  Start a conversation with {dmTarget.username}.
                </p>
              ) : (
                mergedDms.map((m) => {
                  const mine = m.senderId === user?.id;
                  return (
                    <div
                      key={m.id}
                      className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm font-bold ${
                        mine
                          ? 'ml-auto bg-[#3ddc97] text-[#1d2340] border-2 border-[#1d2340]'
                          : 'bg-black/10 dark:bg-white/10'
                      }`}
                    >
                      {m.body}
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={sendDm} className="flex gap-2 pt-2 border-t-2 border-[#1d2340]/15">
              <input
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                maxLength={240}
                placeholder="Write a message..."
                className="tm-input py-2 text-sm"
              />
              <button type="submit" aria-label="Send message" className="tm-btn tm-btn-mint px-3.5">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${reportTarget.username}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e1230]/80"
        >
          <form onSubmit={submitReport} className="tm-card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl">Report {reportTarget.username}</h2>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report modal"
                className="tm-btn tm-btn-cream w-9 h-9 p-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs font-extrabold">
              <span className="block mb-1">Reason</span>
              <textarea
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                rows={3}
                maxLength={300}
                className="tm-input text-sm resize-none"
                required
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="tm-btn tm-btn-cream px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" className="tm-btn tm-btn-coral px-4 py-2 text-sm">
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

export default function FriendsPage() {
  return (
    <AuthGuard title="Sign in to connect with friends">
      <FriendsContent />
    </AuthGuard>
  );
}
