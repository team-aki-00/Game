import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildBffResponse, callAuthenticatedBackend, rejectCrossOrigin } from '@/lib/api/backend';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(128),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export async function POST(req: NextRequest) {
  const csrf = rejectCrossOrigin(req);
  if (csrf) return csrf;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid password details.' },
      { status: 400 },
    );
  }

  const result = await callAuthenticatedBackend('/api/auth/change-password', {
    method: 'POST',
    body: parsed.data,
  });
  return buildBffResponse(result);
}
