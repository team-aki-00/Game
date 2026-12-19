'use strict';

const { z } = require('zod');

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters.')
  .max(16, 'Username cannot exceed 16 characters.')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores.');

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password is too long.');

const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the terms to create an account.' }),
  }),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(128),
  rememberSession: z.boolean().optional().default(true),
});

const forgotPasswordSchema = z.object({
  email: emailSchema,
});

const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

const verifyEmailSchema = z.object({
  token: z.string().min(20).max(200),
});

const shopPurchaseSchema = z.object({
  category: z.enum(['skin', 'f', 't', 'c', 'b', 'p']),
  itemId: z.number().int().min(0).max(30),
});

const settingsSchema = z.object({
  soundEnabled: z.boolean().optional(),
  preferredMapId: z.number().int().min(0).max(6).optional(),
  preferredModeId: z.number().int().min(0).max(5).optional(),
});

const reportSchema = z.object({
  reportedUserId: z.string().uuid(),
  reason: z.string().trim().min(3).max(200),
  messageExcerpt: z.string().trim().max(300).optional(),
});

const playerInputSchema = z.object({
  seq: z.number().int().min(0).max(1_000_000_000),
  ix: z.number().finite().min(-1.1).max(1.1),
  iy: z.number().finite().min(-1.1).max(1.1),
});

const playerActionSchema = z.object({
  action: z.enum(['hit', 'boost']),
});

const chatTextSchema = z.object({
  scope: z.enum(['lobby', 'room', 'dm', 'match']),
  body: z.string().trim().min(1).max(240),
  recipientId: z.string().uuid().optional(),
  roomId: z.string().uuid().optional(),
});

const roomCreateSchema = z.object({
  modeId: z.number().int().min(0).max(5),
  mapId: z.number().int().min(0).max(6),
  isPrivate: z.boolean().default(false),
});

const roomJoinSchema = z.object({
  code: z.string().trim().toUpperCase().min(4).max(10).optional(),
  roomId: z.string().uuid().optional(),
});

const roomConfigSchema = z.object({
  modeId: z.number().int().min(0).max(5).optional(),
  mapId: z.number().int().min(0).max(6).optional(),
});

const uuidSchema = z.string().uuid();

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 240);
}

module.exports = {
  usernameSchema,
  emailSchema,
  passwordSchema,
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  shopPurchaseSchema,
  settingsSchema,
  reportSchema,
  playerInputSchema,
  playerActionSchema,
  chatTextSchema,
  roomCreateSchema,
  roomJoinSchema,
  roomConfigSchema,
  uuidSchema,
  sanitizeText,
};
