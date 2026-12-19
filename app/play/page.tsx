'use client';

import React from 'react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { MultiplayerCanvas } from '@/components/game/MultiplayerCanvas';

export default function PlayPage() {
  return (
    <AuthGuard title="Sign in to join a live match">
      <MultiplayerCanvas />
    </AuthGuard>
  );
}
