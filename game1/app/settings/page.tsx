'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Gamepad2,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { AppShell } from '@/components/ui/AppShell';
import { useApp } from '@/components/providers/AppProviders';
import { clientApiFetch } from '@/lib/api/client';
import type { UserProfile } from '@/game/shared/types';

function SettingsContent() {
  const router = useRouter();
  const { user, setUser, health, refreshHealth, connectionState, logout, showToast } = useApp();
  const [saving, setSaving] = useState(false);

  const updateSound = async (soundEnabled: boolean) => {
    setSaving(true);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>(
      '/api/proxy/profile/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({ soundEnabled }),
      },
    );
    setSaving(false);
    if (res.ok && res.data.user) {
      setUser(res.data.user);
      showToast(soundEnabled ? 'Sound effects enabled' : 'Sound effects muted');
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-10">
        <div>
          <h1 className="font-display text-4xl tm-logo inline-block leading-none">Settings</h1>
          <p className="text-sm font-bold text-[#d9defa] mt-1">
            Audio, controls, account status, and multiplayer server diagnostics.
          </p>
        </div>

        {/* Audio & Account */}
        <section className="tm-card p-5 space-y-4">
          <h2 className="font-display text-2xl">Preferences &amp; Account</h2>

          <div className="flex items-center justify-between gap-4 py-2 border-b-2 border-[#1d2340]/15">
            <div className="flex items-center gap-3">
              {user?.soundEnabled ? (
                <Volume2 className="w-5 h-5 text-[#2fae7c]" />
              ) : (
                <VolumeX className="w-5 h-5 opacity-60" />
              )}
              <div>
                <div className="font-extrabold text-sm">Sound Effects</div>
                <div className="text-xs font-bold opacity-75">
                  Synthesized coin, chest, boost, and hit audio cues
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => updateSound(!(user?.soundEnabled ?? true))}
              className={`tm-btn px-4 py-1.5 text-sm ${
                user?.soundEnabled ? 'tm-btn-mint' : 'tm-btn-cream'
              }`}
            >
              {user?.soundEnabled ? 'On' : 'Muted'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-2 border-b-2 border-[#1d2340]/15">
            <div className="flex items-center gap-3">
              <CheckCircle2
                className={`w-5 h-5 ${user?.emailVerified ? 'text-[#2fae7c]' : 'text-[#d99a12]'}`}
              />
              <div>
                <div className="font-extrabold text-sm">{user?.username}</div>
                <div className="text-xs font-bold opacity-75">
                  {user?.emailVerified
                    ? 'Email address verified'
                    : 'Email verification pending — check your inbox'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="tm-btn tm-btn-coral px-4 py-1.5 text-sm"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </section>

        {/* Controls Reference */}
        <section className="tm-card p-5 space-y-3">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <Gamepad2 className="w-5 h-5" />
            Controls
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm font-bold">
            <div className="p-3 rounded-xl bg-black/5 flex justify-between">
              <span>Move</span>
              <span className="font-extrabold">WASD / Arrows / Joystick</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 flex justify-between">
              <span>Hit &amp; Steal Coins</span>
              <span className="font-extrabold">Space / J / HIT Button</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 flex justify-between">
              <span>Speed Boost (3 coins)</span>
              <span className="font-extrabold">B / BOOST Button</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 flex justify-between">
              <span>Menu / Exit Match</span>
              <span className="font-extrabold">Esc / P</span>
            </div>
          </div>
        </section>

        {/* Live Multiplayer Server Info */}
        <section className="tm-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl flex items-center gap-2">
              <Server className="w-5 h-5" />
              Multiplayer Server
            </h2>
            <button
              type="button"
              onClick={refreshHealth}
              className="tm-btn tm-btn-cream px-3 py-1.5 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Check Health
            </button>
          </div>
          <div className="text-sm font-bold space-y-1.5">
            <div className="flex items-center gap-2">
              {health.reachable ? (
                <Wifi className="w-4 h-4 text-[#2fae7c]" />
              ) : (
                <WifiOff className="w-4 h-4 text-[#b42318]" />
              )}
              <span>
                Status: {health.reachable ? 'Reachable' : 'Unreachable'} · Socket:{' '}
                <span className="capitalize">{connectionState}</span>
              </span>
            </div>
            <div className="text-xs opacity-80 break-all">Endpoint: {health.serverUrl}</div>
            {health.reachable && (
              <div className="text-xs opacity-80 tabular-nums">
                Online players: {health.onlinePlayers ?? 0} · Active rooms: {health.activeRooms ?? 0}
              </div>
            )}
            {health.error && (
              <p className="text-xs font-extrabold text-[#b42318]">{health.error}</p>
            )}
          </div>
        </section>

        {/* Online Progression Policy */}
        <section className="tm-card p-5 space-y-2">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#2fae7c]" />
            Online Progression Policy
          </h2>
          <p className="text-sm font-bold opacity-85">
            Trailmates Online is strictly server-authoritative. Coins, gems, XP, RP, wins,
            cosmetics, and friends are verified and stored exclusively on the multiplayer server.
          </p>
        </section>
      </div>
    </AppShell>
  );
}

export default function SettingsPage() {
  return (
    <AuthGuard title="Sign in to view settings">
      <SettingsContent />
    </AuthGuard>
  );
}
