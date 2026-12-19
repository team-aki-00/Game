'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, LogIn } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { useApp } from '@/components/providers/AppProviders';
import { clientApiFetch } from '@/lib/api/client';
import type { UserProfile } from '@/game/shared/types';

export default function LoginPage() {
  const router = useRouter();
  const { setUser, showToast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both your email address and password.');
      return;
    }

    setLoading(true);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        rememberSession,
      }),
    });
    setLoading(false);

    if (!res.ok || !res.data.user) {
      setError(res.data?.error || 'Could not sign in. Please verify your credentials.');
      return;
    }

    setUser(res.data.user);
    showToast(`Welcome back, ${res.data.user.username}!`);
    router.push('/');
  }

  return (
    <AppShell>
      <div className="min-h-[72vh] flex items-center justify-center py-4">
        <div className="tm-card w-full max-w-md p-6 sm:p-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="font-display text-3xl leading-none">Sign In</h1>
              <p className="text-xs font-bold opacity-75 mt-1">Trailmates Online Account</p>
            </div>
            <HeroPreview skinId={0} size={56} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <label className="block">
              <span className="block text-sm font-extrabold mb-1">Email address</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="tm-input"
              />
            </label>

            <label className="block">
              <span className="block text-sm font-extrabold mb-1">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="tm-input"
              />
            </label>

            <div className="flex items-center justify-between text-xs font-extrabold">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="w-4 h-4 accent-[#3ddc97]"
                />
                <span>Remember session</span>
              </label>
              <Link href="/forgot-password" className="underline hover:opacity-80">
                Forgot password?
              </Link>
            </div>

            {error && (
              <div
                role="alert"
                className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-2 border-[#b42318] rounded-xl px-3 py-2"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="tm-btn tm-btn-mint w-full py-3 text-xl"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-sm font-bold mt-5 opacity-85">
            New to Trailmates?{' '}
            <Link href="/register" className="underline font-extrabold">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
