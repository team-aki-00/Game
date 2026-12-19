'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, UserPlus } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { HeroPreview } from '@/components/game/HeroPreview';
import { useApp } from '@/components/providers/AppProviders';
import { clientApiFetch } from '@/lib/api/client';
import type { UserProfile } from '@/game/shared/types';

export default function RegisterPage() {
  const router = useRouter();
  const { setUser, showToast } = useApp();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanUser = username.trim();
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(cleanUser)) {
      setError('Username must be 3-16 characters using only letters, numbers, or underscores.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms of Play to create your account.');
      return;
    }

    setLoading(true);
    const res = await clientApiFetch<{ user?: UserProfile; error?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: cleanUser,
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
        acceptTerms: true,
      }),
    });
    setLoading(false);

    if (!res.ok || !res.data.user) {
      setError(res.data?.error || 'Could not create account.');
      return;
    }

    setUser(res.data.user);
    showToast(`Welcome to Trailmates Online, ${res.data.user.username}!`);
    router.push('/');
  }

  return (
    <AppShell>
      <div className="min-h-[76vh] flex items-center justify-center py-4">
        <div className="tm-card w-full max-w-md p-6 sm:p-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="font-display text-3xl leading-none">Create Account</h1>
              <p className="text-xs font-bold opacity-75 mt-1">Jump straight into Trailmates Online</p>
            </div>
            <HeroPreview skinId={6} size={56} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            <label className="block">
              <span className="block text-sm font-extrabold mb-1">Username</span>
              <input
                type="text"
                autoComplete="username"
                maxLength={16}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. TrailExplorer"
                className="tm-input"
              />
            </label>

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
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="tm-input"
              />
            </label>

            <label className="block">
              <span className="block text-sm font-extrabold mb-1">Confirm password</span>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                className="tm-input"
              />
            </label>

            <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#3ddc97]"
              />
              <span>
                I accept the fair-play rules and terms of service for Trailmates Online.
              </span>
            </label>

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
              className="tm-btn tm-btn-sun w-full py-3 text-xl"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-sm font-bold mt-5 opacity-85">
            Already have an account?{' '}
            <Link href="/login" className="underline font-extrabold">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
