import { Router } from 'express';
import { z } from 'zod';
import {
  registerSchema,
  loginSchema,
  updatePrefsSchema,
  registerUser,
  loginUser,
  refreshAccessToken,
  regenerateInviteCode,
  changeUserPassword,
  createPasswordResetToken,
  resetPasswordWithToken,
  deleteUserAccount,
} from '../services/auth.service.js';
import { getPatientDoctors, revokeDoctorPatientLink } from '../services/doctor.service.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { query } from '../config/db.js';
import { env } from '../config/env.js';

export const authRouter = Router();

function setAuthCookies(res: import('express').Response, accessToken: string, refreshToken: string) {
  const secure = env.NODE_ENV === 'production';
  res.cookie('sweety_token', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 60 * 60 * 1000,
  });
  res.cookie('sweety_refresh', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

authRouter.post(
  '/register',
  rateLimit({ max: env.AUTH_RATE_LIMIT_MAX_REQUESTS, prefix: 'auth' }),
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const result = await registerUser(input);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(201).json(result);
  }),
);

authRouter.post(
  '/login',
  rateLimit({ max: env.AUTH_RATE_LIMIT_MAX_REQUESTS, prefix: 'auth' }),
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const result = await loginUser(input);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json(result);
  }),
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const bodySchema = z.object({ refreshToken: z.string().optional() });
    const parsed = bodySchema.parse(req.body ?? {});
    const token = parsed.refreshToken || req.cookies?.sweety_refresh;
    if (!token) {
      throw new AppError(401, 'Refresh token required', 'UNAUTHORIZED');
    }
    const tokens = await refreshAccessToken(token);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    res.json(tokens);
  }),
);

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('sweety_token');
  res.clearCookie('sweety_refresh');
  res.json({ ok: true });
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const doctors = user.role === 'patient' ? await getPatientDoctors(user.id) : [];
    res.json({ user, doctors });
  }),
);

authRouter.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const input = updatePrefsSchema.parse(req.body);
    const nextLow = input.targetLow ?? user.targetLow;
    const nextHigh = input.targetHigh ?? user.targetHigh;
    if (nextLow >= nextHigh) {
      throw new AppError(400, 'Target low must be lower than target high', 'VALIDATION_ERROR');
    }
    const updated = await query<{
      id: string;
      email: string;
      full_name: string;
      role: 'patient' | 'doctor';
      invite_code: string | null;
      unit_preference: 'mg/dL' | 'mmol/L';
      target_low: number;
      target_high: number;
      specialty: string | null;
    }>(
      `UPDATE users
       SET full_name = $1, unit_preference = $2, target_low = $3, target_high = $4, specialty = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING id, email, full_name, role, invite_code, unit_preference, target_low, target_high, specialty`,
      [
        input.fullName ?? user.fullName,
        input.unitPreference ?? user.unitPreference,
        nextLow,
        nextHigh,
        input.specialty !== undefined ? input.specialty : user.specialty,
        user.id,
      ],
    );
    const row = updated.rows[0];
    res.json({
      user: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        inviteCode: row.invite_code,
        unitPreference: row.unit_preference,
        targetLow: row.target_low,
        targetHigh: row.target_high,
        specialty: row.specialty,
      },
    });
  }),
);

authRouter.post(
  '/invite-code/regenerate',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const inviteCode = await regenerateInviteCode(req.user!.id);
    res.json({ inviteCode });
  }),
);

authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = z
      .object({
        currentPassword: z.string().min(1, 'Current password is required'),
        newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
      })
      .parse(req.body);
    const result = await changeUserPassword(req.user!.id, input.currentPassword, input.newPassword);
    res.json(result);
  }),
);

authRouter.post(
  '/forgot-password',
  rateLimit({ max: env.AUTH_RATE_LIMIT_MAX_REQUESTS, prefix: 'auth' }),
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().trim().email('Enter a valid email') }).parse(req.body);
    const result = await createPasswordResetToken(email);
    res.json(result);
  }),
);

authRouter.post(
  '/reset-password',
  rateLimit({ max: env.AUTH_RATE_LIMIT_MAX_REQUESTS, prefix: 'auth' }),
  asyncHandler(async (req, res) => {
    const input = z
      .object({
        resetToken: z.string().min(10, 'Reset token is required'),
        newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
      })
      .parse(req.body);
    const result = await resetPasswordWithToken(input.resetToken, input.newPassword);
    res.json(result);
  }),
);

authRouter.delete(
  '/doctors/:doctorId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const doctorId = z.string().uuid().parse(req.params.doctorId);
    const result = await revokeDoctorPatientLink(doctorId, req.user!.id, req.user!.id);
    res.json(result);
  }),
);

authRouter.delete(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { password } = z.object({ password: z.string().min(1, 'Password is required to delete account') }).parse(req.body);
    const result = await deleteUserAccount(req.user!.id, password);
    res.clearCookie('sweety_token');
    res.clearCookie('sweety_refresh');
    res.json(result);
  }),
);
