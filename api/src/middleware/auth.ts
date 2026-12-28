import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError } from './error.js';

export type UserRole = 'patient' | 'doctor';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  inviteCode: string | null;
  unitPreference: 'mg/dL' | 'mmol/L';
  targetLow: number;
  targetHigh: number;
  specialty: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  type: 'access' | 'refresh';
}

export function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookieToken = req.cookies?.sweety_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    let decoded: TokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    } catch {
      throw new AppError(401, 'Invalid or expired access token', 'TOKEN_EXPIRED');
    }

    if (decoded.type !== 'access') {
      throw new AppError(401, 'Invalid token type', 'INVALID_TOKEN');
    }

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
      `SELECT id, email, full_name, role, invite_code, unit_preference, target_low, target_high, specialty
       FROM users WHERE id = $1`,
      [decoded.sub],
    );

    const row = res.rows[0];
    if (!row) {
      throw new AppError(401, 'Account not found', 'UNAUTHORIZED');
    }

    req.user = {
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

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          `This endpoint requires role: ${roles.join(' or ')}`,
          'FORBIDDEN',
        ),
      );
      return;
    }
    next();
  };
}
