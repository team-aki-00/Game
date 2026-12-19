'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, KeyRound } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { clientApiFetch } from '@/lib/api/client';

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError('Missing password reset token.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    const res = await clientApiFetch<{ message?: string; error?: string }>(
      '/api/auth/reset-password',
      { method: 'POST', body: JSON.stringify({ token, password }) },
    );
    setLoading(false);
    if (!res.ok) {
      setError(res.data?.error || 'Could not reset password.');
      return;
    }
    setSuccess(res.data.message || 'Password updated. You can now sign in.');
  }

  return (
    <div className="tm-card w-full max-w-md p-6 sm:p-7 space-y-4">
      <h1 className="font-display text-3xl leading-none">Choose New Password</h1>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <label className="block">
          <span className="block text-sm font-extrabold mb-1">New password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="tm-input" placeholder="At least 8 characters" />
        </label>
        <label className="block">
          <span className="block text-sm font-extrabold mb-1">Confirm password</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="tm-input" placeholder="Repeat password" />
        </label>
        {error && <div role="alert" className="text-sm font-extrabold text-[#b42318] bg-[#fee4e2] border-2 border-[#b42318] rounded-xl px-3 py-2">{error}</div>}
        {success && <div role="status" className="text-sm font-extrabold text-[#065f46] bg-[#d1fae5] border-2 border-[#065f46] rounded-xl px-3 py-2">{success}</div>}
        <button type="submit" disabled={loading} className="tm-btn tm-btn-mint w-full py-3 text-lg">
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <KeyRound className="w-5 h-5" />}
          Update Password
        </button>
      </form>
      <p className="text-center text-sm font-bold"><Link href="/login" className="underline">Return to Sign In</Link></p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <AppShell>
      <div className="min-h-[68vh] flex items-center justify-center">
        <Suspense fallback={<div className="tm-card p-6 font-display">Loading...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </AppShell>
  );
}
