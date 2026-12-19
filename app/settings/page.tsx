'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Gamepad2,
  KeyRound,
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

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwMessage({ type: 'err', text: 'Complete all password fields.' });
      return;
    }
    if (newPassword.length < 8) {
      setPwMessage({ type: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMessage({ type: 'err', text: 'New passwords do not match.' });
      return;
    }

    setPwSaving(true);
    const res = await clientApiFetch<{ ok?: boolean; message?: string; error?: string }>(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      },
    );
    setPwSaving(false);

    if (!res.ok) {
      setPwMessage({ type: 'err', text: res.data?.error || 'Could not update password.' });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwMessage({ type: 'ok', text: res.data?.message || 'Password updated successfully.' });
    showToast('Password updated!');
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
            Audio, password, controls, account status, and multiplayer server diagnostics.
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

          <div className="flex items-center justify-between gap-4 py-2">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#2fae7c]" />
              <div>
                <div className="font-extrabold text-sm">{user?.username}</div>
                <div className="text-xs font-bold opacity-75">{user?.email}</div>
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

        {/* Change Password */}
        <section className="tm-card p-5 space-y-4">
          <div>
            <h2 className="font-display text-2xl flex items-center gap-2">
              <KeyRound className="w-5 h-5" />
              Change Password
            </h2>
            <p className="text-xs font-bold opacity-75 mt-1">
              Update your account password anytime while signed in. Updating your password signs out
              other active devices. Because there is no email delivery service, forgotten passwords
              require manual account recovery by the server administrator.
            </p>
          </div>
          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="tm-input"
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password (8+ chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="tm-input"
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="tm-input"
            />
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
              {pwMessage ? (
                <p
                  role="alert"
                  className={`text-xs font-extrabold ${
                    pwMessage.type === 'ok' ? 'text-[#1c7c54]' : 'text-[#b42318]'
                  }`}
                >
                  {pwMessage.text}
                </p>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={pwSaving}
                className="tm-btn tm-btn-sun px-4 py-2 text-sm"
              >
                {pwSaving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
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
