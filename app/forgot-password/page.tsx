'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Loader2, Mail } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { clientApiFetch } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    const res = await clientApiFetch<{ message?: string; error?: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      },
    );
    setLoading(false);
    if (!res.ok) {
      setError(res.data?.error || 'Could not send reset email.');
      return;
    }
    setMessage(
      res.data.message || 'If an account matches that email, a reset link has been sent.',
    );
  }

  return (
    <AppShell>
      <div className="min-h-[68vh] flex items-center justify-center">
        <div className="tm-card w-full max-w-md p-6 sm:p-7 space-y-4">
          <div>
            <h1 className="font-display text-3xl leading-none">Reset Password</h1>
            <p className="text-sm font-bold opacity-75 mt-1.5">
              Enter your account email to receive a password reset link.
            </p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="block text-sm font-extrabold mb-1">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="tm-input"
              />
            </label>
            {error && (
              <div role="alert" className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-2 border-[#b42318] rounded-xl px-3 py-2">
                {error}
              </div>
            )}
            {message && (
              <div role="status" className="text-sm font-extrabold text-[#065f46] bg-[#d1fae5] border-2 border-[#065f46] rounded-xl px-3 py-2">
                {message}
              </div>
            )}
            <button type="submit" disabled={loading} className="tm-btn tm-btn-sun w-full py-3 text-lg">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mail className="w-5 h-5" />}
              Send Reset Link
            </button>
          </form>
          <p className="text-center text-sm font-bold opacity-80">
            <Link href="/login" className="underline">Back to Sign In</Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
