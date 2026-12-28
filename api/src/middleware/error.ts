import { z } from 'zod';
import { query } from '../config/db.js';
import type { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'APP_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      details: err.details,
    });
    return;
  }

  if (err instanceof z.ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    const firstIssue = err.issues[0]?.message ?? 'Validation failed';
    res.status(400).json({
      error: firstIssue,
      code: 'VALIDATION_ERROR',
      details: fieldErrors,
    });
    return;
  }

  // PostgreSQL error codes
  const pgErr = err as { code?: string; constraint?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    const isSlotConflict =
      pgErr.constraint === 'unique_user_date_slot' ||
      (pgErr.detail && pgErr.detail.includes('reading_date'));
    res.status(409).json({
      error: isSlotConflict
        ? 'A reading already exists for this date and slot. Only one reading per slot per day is allowed — edit the existing entry instead.'
        : 'A record with this unique value already exists.',
      code: isSlotConflict ? 'DUPLICATE_SLOT' : 'CONFLICT',
    });
    return;
  }

  if (pgErr?.code === '23514') {
    res.status(400).json({
      error: 'Input violates database range constraint (glucose must be 40–600 mg/dL).',
      code: 'CONSTRAINT_VIOLATION',
    });
    return;
  }

  if (pgErr?.code === '22P02') {
    res.status(400).json({
      error: 'Invalid identifier or value format.',
      code: 'INVALID_FORMAT',
    });
    return;
  }

  console.error('[api:error]', err);
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}

export function asyncHandler<T extends Request>(
  fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: T, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export async function writeAuditLog(params: {
  actorId: string | null;
  targetUserId: string | null;
  action: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const id = (await import('node:crypto')).randomUUID();
    await query(
      `INSERT INTO audit_logs (id, actor_id, target_user_id, action, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [id, params.actorId, params.targetUserId, params.action, JSON.stringify(params.metadata ?? {})],
    );
  } catch {
    // Audit write should never break primary request flow
  }
}
