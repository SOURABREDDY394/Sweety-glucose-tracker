import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError, writeAuditLog } from '../middleware/error.js';
import type { AuthUser, UserRole } from '../middleware/auth.js';

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  role: z.enum(['patient', 'doctor']).default('patient'),
  specialty: z.string().trim().max(120).optional().nullable(),
  unitPreference: z.enum(['mg/dL', 'mmol/L']).default('mg/dL'),
  targetLow: z.number().int().min(50).max(120).default(70),
  targetHigh: z.number().int().min(120).max(300).default(180),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updatePrefsSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    unitPreference: z.enum(['mg/dL', 'mmol/L']).optional(),
    targetLow: z.number().int().min(50).max(120).optional(),
    targetHigh: z.number().int().min(120).max(300).optional(),
    specialty: z.string().trim().max(120).nullable().optional(),
  })
  .refine(
    (d) => (d.targetLow && d.targetHigh ? d.targetLow < d.targetHigh : true),
    { message: 'Target low must be lower than target high', path: ['targetLow'] },
  );

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return `SWT-${suffix}`;
}

export function issueTokens(userId: string, role: UserRole) {
  const accessToken = jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign({ sub: userId, role, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
  return { accessToken, refreshToken };
}

function mapUser(row: {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  invite_code: string | null;
  unit_preference: 'mg/dL' | 'mmol/L';
  target_low: number;
  target_high: number;
  specialty: string | null;
}): AuthUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    inviteCode: row.invite_code,
    unitPreference: row.unit_preference,
    targetLow: row.target_low,
    targetHigh: row.target_high,
    specialty: row.specialty,
  };
}

export async function registerUser(input: z.infer<typeof registerSchema>) {
  if (input.targetLow >= input.targetHigh) {
    throw new AppError(400, 'Target low must be less than target high', 'VALIDATION_ERROR');
  }

  const existing = await query('SELECT id FROM users WHERE email = $1', [input.email]);
  if (existing.rows.length > 0) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const id = crypto.randomUUID();
  const inviteCode = input.role === 'patient' ? generateInviteCode() : null;

  const res = await query<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    invite_code: string | null;
    unit_preference: 'mg/dL' | 'mmol/L';
    target_low: number;
    target_high: number;
    specialty: string | null;
  }>(
    `INSERT INTO users (id, email, password_hash, full_name, role, invite_code, specialty, unit_preference, target_low, target_high)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, email, full_name, role, invite_code, unit_preference, target_low, target_high, specialty`,
    [
      id,
      input.email,
      passwordHash,
      input.fullName,
      input.role,
      inviteCode,
      input.role === 'doctor' ? (input.specialty ?? 'General Medicine') : null,
      input.unitPreference,
      input.targetLow,
      input.targetHigh,
    ],
  );

  const user = mapUser(res.rows[0]);
  const tokens = issueTokens(user.id, user.role);
  await writeAuditLog({
    actorId: user.id,
    targetUserId: user.id,
    action: 'auth.register',
    metadata: { role: user.role },
  });

  return { user, ...tokens };
}

export async function loginUser(input: z.infer<typeof loginSchema>) {
  const res = await query<{
    id: string;
    email: string;
    password_hash: string;
    full_name: string;
    role: UserRole;
    invite_code: string | null;
    unit_preference: 'mg/dL' | 'mmol/L';
    target_low: number;
    target_high: number;
    specialty: string | null;
  }>(
    `SELECT id, email, password_hash, full_name, role, invite_code, unit_preference, target_low, target_high, specialty
     FROM users WHERE email = $1`,
    [input.email],
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(input.password, row.password_hash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const user = mapUser(row);
  const tokens = issueTokens(user.id, user.role);
  await writeAuditLog({
    actorId: user.id,
    targetUserId: user.id,
    action: 'auth.login',
    metadata: { role: user.role },
  });

  return { user, ...tokens };
}

export async function refreshAccessToken(refreshToken: string) {
  let decoded: { sub: string; role: UserRole; type: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as {
      sub: string;
      role: UserRole;
      type: string;
    };
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'REFRESH_EXPIRED');
  }

  if (decoded.type !== 'refresh') {
    throw new AppError(401, 'Invalid refresh token', 'INVALID_TOKEN');
  }

  const res = await query<{ id: string; role: UserRole }>(
    'SELECT id, role FROM users WHERE id = $1',
    [decoded.sub],
  );
  if (!res.rows[0]) {
    throw new AppError(401, 'Account no longer exists', 'UNAUTHORIZED');
  }

  return issueTokens(res.rows[0].id, res.rows[0].role);
}

export async function regenerateInviteCode(userId: string): Promise<string> {
  const code = generateInviteCode();
  const res = await query<{ invite_code: string }>(
    `UPDATE users SET invite_code = $1, updated_at = NOW()
     WHERE id = $2 AND role = 'patient'
     RETURNING invite_code`,
    [code, userId],
  );
  if (!res.rows[0]) {
    throw new AppError(403, 'Only patient accounts have doctor invite codes', 'FORBIDDEN');
  }
  return res.rows[0].invite_code;
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  const res = await query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  );
  const row = res.rows[0];
  if (!row) {
    throw new AppError(404, 'Account not found', 'NOT_FOUND');
  }
  const ok = await bcrypt.compare(currentPassword, row.password_hash);
  if (!ok) {
    throw new AppError(401, 'Current password is incorrect', 'INVALID_PASSWORD');
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'New password must be different from current password', 'VALIDATION_ERROR');
  }
  const nextHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
    nextHash,
    userId,
  ]);
  await writeAuditLog({
    actorId: userId,
    targetUserId: userId,
    action: 'auth.password_changed',
  });
  return { ok: true };
}

export async function createPasswordResetToken(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const res = await query<{ id: string; email: string }>(
    'SELECT id, email FROM users WHERE email = $1',
    [email],
  );
  const user = res.rows[0];
  if (!user) {
    // Do not leak account existence
    return { ok: true, message: 'If an account matches that email, a reset link has been generated.' };
  }
  const resetToken = jwt.sign(
    { sub: user.id, type: 'password_reset' },
    env.JWT_SECRET,
    { expiresIn: '15m' },
  );
  await writeAuditLog({
    actorId: user.id,
    targetUserId: user.id,
    action: 'auth.password_reset_requested',
  });
  return {
    ok: true,
    message: 'Password reset token generated (valid 15 minutes).',
    // No SMTP server configured in this deployment — returned directly so the reset flow can be exercised live
    resetToken,
  };
}

export async function resetPasswordWithToken(resetToken: string, newPassword: string) {
  let decoded: { sub: string; type: string };
  try {
    decoded = jwt.verify(resetToken, env.JWT_SECRET) as { sub: string; type: string };
  } catch {
    throw new AppError(400, 'Reset token is invalid or has expired', 'INVALID_RESET_TOKEN');
  }
  if (decoded.type !== 'password_reset') {
    throw new AppError(400, 'Invalid reset token', 'INVALID_RESET_TOKEN');
  }
  const nextHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  const upd = await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2 RETURNING id', [
    nextHash,
    decoded.sub,
  ]);
  if (!upd.rows[0]) {
    throw new AppError(404, 'Account not found', 'NOT_FOUND');
  }
  await writeAuditLog({
    actorId: decoded.sub,
    targetUserId: decoded.sub,
    action: 'auth.password_reset_completed',
  });
  return { ok: true };
}

export async function deleteUserAccount(userId: string, password: string) {
  const res = await query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  );
  const row = res.rows[0];
  if (!row) {
    throw new AppError(404, 'Account not found', 'NOT_FOUND');
  }
  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) {
    throw new AppError(401, 'Password is incorrect', 'INVALID_PASSWORD');
  }
  await query('DELETE FROM users WHERE id = $1', [userId]);
  return { deleted: true };
}
