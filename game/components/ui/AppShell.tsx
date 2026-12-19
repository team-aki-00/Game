'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { InviteBanner } from '@/components/game/InviteBanner';
import { WorldBackdrop } from '@/components/game/WorldBackdrop';

const NAV_LINKS = [
  { href: '/', label: 'Play' },
  { href: '/lobby', label: 'Lobby' },
  { href: '/friends', label: 'Friends' },
  { href: '/profile', label: 'Profile' },
  { href: '/leaderboard', label: 'Leaderboard' },
];

export function AppShell({
  children,
  mapId = 0,
}: {
  children: React.ReactNode;
  mapId?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, connectionState, reconnectSocket, logout, health } = useApp();

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      <WorldBackdrop mapId={mapId} />
      <InviteBanner />

      <header className="sticky top-0 z-30 border-b-[3px] border-[#1d2340] bg-[#181c42]/92">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="font-display text-2xl sm:text-3xl tm-logo whitespace-nowrap shrink-0 leading-none"
          >
            Trailmates
          </Link>

          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`font-display text-base whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-[#ffc928] underline underline-offset-4 decoration-2' : 'text-[#fff6df] hover:text-[#ffc928]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <>
                <Link
                  href="/settings"
                  className="hidden sm:inline-flex items-center gap-2 text-xs font-extrabold text-[#d9defa] hover:text-[#fff6df] whitespace-nowrap shrink-0"
                  title={`Multiplayer server: ${health.serverUrl}`}
                >
                  {connectionState === 'connected' ? (
                    <Wifi className="w-4 h-4 text-[#3ddc97]" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-[#ff6b57]" />
                  )}
                  <span className="tabular-nums">{user.username}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="tm-btn tm-btn-cream px-3 py-1.5 text-sm"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <Link href="/login" className="tm-btn tm-btn-mint px-4 py-1.5 text-sm">
                Sign in
              </Link>
            )}
          </div>
        </div>

        {/* Mobile single-row navigation fitted for 390px */}
        <nav
          className="md:hidden flex items-center justify-between gap-2 px-3 pb-2.5 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`font-display text-[13px] whitespace-nowrap shrink-0 ${
                  active ? 'text-[#ffc928]' : 'text-[#d9defa]'
                }`}
              >
                {item.href === '/leaderboard' ? 'Ranks' : item.label}
              </Link>
            );
          })}
          <Link
            href="/settings"
            className={`font-display text-[13px] whitespace-nowrap shrink-0 ${
              pathname === '/settings' ? 'text-[#ffc928]' : 'text-[#d9defa]'
            }`}
          >
            Settings
          </Link>
        </nav>
      </header>

      {/* Honest connection-lost banner when authenticated user's socket disconnects */}
      {user && (connectionState === 'error' || connectionState === 'reconnecting') && (
        <div
          role="alert"
          className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3"
        >
          <div className="tm-card px-4 py-2.5 flex items-center justify-between gap-3 bg-[#ffefc2] text-[#1d2340]">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <WifiOff className="w-4 h-4 text-[#d92d20] shrink-0" />
              <span>
                {connectionState === 'reconnecting'
                  ? 'Connection lost — attempting automatic reconnection to the multiplayer server...'
                  : 'Unable to connect to the live multiplayer server. Online play requires an active connection.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => reconnectSocket()}
              className="tm-btn tm-btn-sun px-3 py-1 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
