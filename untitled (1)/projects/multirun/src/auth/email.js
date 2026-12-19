'use strict';

const { config } = require('../config/env');

async function sendEmail({ to, subject, text, html }) {
  if (!config.emailProviderApiKey) {
    console.warn(`[Trailmates Email] EMAIL_PROVIDER_API_KEY not configured. Skipped sending "${subject}".`);
    return { sent: false, reason: 'provider_not_configured' };
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.emailProviderApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [to],
      subject,
      text,
      html,
    }),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => 'unknown');
    console.error('[Trailmates Email] Delivery failed:', response.status, errText);
    return { sent: false, reason: 'delivery_failed' };
  }
  return { sent: true };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

async function sendVerificationEmail(to, username, token) {
  const link = `${config.appBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(username);
  return sendEmail({
    to,
    subject: 'Verify your Trailmates Online account',
    text: `Welcome to Trailmates Online, ${username}! Verify your email here: ${link}`,
    html: `<div style="font-family:Nunito,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:3px solid #1d2340;border-radius:16px;background:#fff6df;color:#1d2340;">
      <h1 style="margin:0 0 12px;">Welcome, ${safeName}!</h1>
      <p>Click the button below to verify your email address for Trailmates Online.</p>
      <p><a href="${link}" style="display:inline-block;padding:12px 24px;background:#3ddc97;color:#1d2340;font-weight:800;text-decoration:none;border:3px solid #1d2340;border-radius:12px;">Verify Email</a></p>
      <p style="font-size:12px;color:#5d6385;">If you did not create this account, you can ignore this email.</p>
    </div>`,
  });
}

async function sendPasswordResetEmail(to, username, token) {
  const link = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(username);
  return sendEmail({
    to,
    subject: 'Reset your Trailmates Online password',
    text: `Hi ${username}, reset your Trailmates Online password here: ${link}`,
    html: `<div style="font-family:Nunito,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:3px solid #1d2340;border-radius:16px;background:#fff6df;color:#1d2340;">
      <h1 style="margin:0 0 12px;">Reset password</h1>
      <p>Hi ${safeName}, we received a request to reset your password.</p>
      <p><a href="${link}" style="display:inline-block;padding:12px 24px;background:#ffc928;color:#1d2340;font-weight:800;text-decoration:none;border:3px solid #1d2340;border-radius:12px;">Choose New Password</a></p>
      <p style="font-size:12px;color:#5d6385;">This link expires in 1 hour. If you did not request it, no action is needed.</p>
    </div>`,
  });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail };
