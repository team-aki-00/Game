'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { clientApiFetch } from '@/lib/api/client';

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email...' : 'Verification token is missing.',
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    clientApiFetch<{ message?: string; error?: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setStatus('ok');
        setMessage(res.data.message || 'Email verified successfully!');
      } else {
        setStatus('error');
        setMessage(res.data?.error || 'Verification link is invalid or expired.');
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="tm-card w-full max-w-md p-7 text-center space-y-4">
      <div className="flex justify-center">
        {status === 'loading' && <Loader2 className="w-12 h-12 animate-spin text-[#4cc9f0]" />}
        {status === 'ok' && <CheckCircle2 className="w-12 h-12 text-[#16a34a]" />}
        {status === 'error' && <XCircle className="w-12 h-12 text-[#dc2626]" />}
      </div>
      <h1 className="font-display text-3xl">Email Verification</h1>
      <p className="text-sm font-bold opacity-80">{message}</p>
      <Link href="/login" className="tm-btn tm-btn-mint px-6 py-2.5 text-lg">
        Go to Sign In
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AppShell>
      <div className="min-h-[68vh] flex items-center justify-center">
        <Suspense fallback={<div className="tm-card p-6 font-display">Loading...</div>}>
          <VerifyEmailContent />
        </Suspense>
      </div>
    </AppShell>
  );
}
