'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { MODES } from '@/game/shared/constants';
import { useApp } from '@/components/providers/AppProviders';

export function InviteBanner() {
  const { invitations, dismissInvitation, socket, showToast } = useApp();
  const router = useRouter();
  const active = invitations[0];
  if (!active) return null;

  const modeName = MODES[active.modeId]?.n || 'Match';

  const handleAccept = () => {
    if (!socket) {
      showToast('Multiplayer connection required to accept invitations.');
      return;
    }
    socket.emit(
      'room:join',
      { roomId: active.roomId, code: active.roomCode, inviteId: active.id },
      (res: { ok?: boolean; error?: string }) => {
        dismissInvitation(active.id);
        if (res?.ok) {
          router.push('/lobby');
        } else {
          showToast(res?.error || 'Could not join room.');
        }
      },
    );
  };

  const handleDecline = () => {
    socket?.emit('room:inviteDecline', { inviteId: active.id });
    dismissInvitation(active.id);
  };

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,460px)] tm-card p-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="font-display text-base leading-tight truncate">
          {active.inviter.username} invited you!
        </p>
        <p className="text-xs font-bold opacity-75">
          {modeName} · Room {active.roomCode}
        </p>
      </div>
      <button type="button" onClick={handleAccept} className="tm-btn tm-btn-mint px-3 py-1.5 text-sm">
        Join
      </button>
      <button type="button" onClick={handleDecline} className="tm-btn tm-btn-coral px-3 py-1.5 text-sm">
        Decline
      </button>
    </div>
  );
}
