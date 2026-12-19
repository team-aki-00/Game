'use client';

import React from 'react';
import Link from 'next/link';
import { Loader2, Lock } from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';

export function AuthGuard({
  children,
  title = 'Sign in to play online',
  description = 'Trailmates Online requires a verified player account and live connection to the multiplayer server. Offline play and bots have been removed.',
}: {
  children: React.ReactNode;
  title?: string;
  description?: string;
}) {
  const { user, authLoading } = useApp();

  if (authLoading) {
    return (
      <AppShell>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="tm-card px-8 py-6 flex items-center gap-3 font-display text-xl">
            <Loader2 className="w-6 h-6 animate-spin" />
            Checking online session...
          </div>
        </div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="min-h-[65vh] flex items-center justify-center py-6">
          <div className="tm-card w-full max-w-lg p-7 text-center space-y-5">
            <div className="flex items-center justify-center gap-3">
              <HeroPreview skinId={0} size={68} />
              <HeroPreview skinId={3} size={68} />
              <HeroPreview skinId={4} size={68} />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider opacity-70">
                <Lock className="w-3.5 h-3.5" />
                Account Required
              </div>
              <h1 className="font-display text-3xl leading-tight">{title}</h1>
              <p className="text-sm font-bold opacity-80 max-w-md mx-auto">{description}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
              <Link href="/login" className="tm-btn tm-btn-mint px-7 py-3 text-lg">
                Sign In
              </Link>
              <Link href="/register" className="tm-btn tm-btn-sun px-7 py-3 text-lg">
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return <>{children}</>;
}
