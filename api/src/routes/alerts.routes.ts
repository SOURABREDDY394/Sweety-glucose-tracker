import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { query } from '../config/db.js';
import { assertDoctorLinkedToPatient } from '../services/doctor.service.js';

export const alertsRouter = Router();

alertsRouter.use(requireAuth);

alertsRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const resRows = await query<{
      id: string;
      reading_id: string | null;
      severity: string;
      value_mgdl: number;
      message: string;
      acknowledged: boolean;
      acknowledged_at: string | Date | null;
      created_at: string | Date;
    }>(
      `SELECT id, reading_id, severity, value_mgdl, message, acknowledged, acknowledged_at, created_at
       FROM alerts
       WHERE user_id = $1
       ORDER BY acknowledged ASC, created_at DESC
       LIMIT 40`,
      [req.user!.id],
    );

    res.json({
      items: resRows.rows.map((r) => ({
        id: r.id,
        readingId: r.reading_id,
        severity: r.severity,
        valueMgdl: Number(r.value_mgdl),
        message: r.message,
        acknowledged: r.acknowledged,
        acknowledgedAt: r.acknowledged_at
          ? r.acknowledged_at instanceof Date
            ? r.acknowledged_at.toISOString()
            : String(r.acknowledged_at)
          : null,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      })),
    });
  }),
);

alertsRouter.patch(
  '/:id/ack',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const existing = await query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM alerts WHERE id = $1`,
      [id],
    );
    const alert = existing.rows[0];
    if (!alert) {
      throw new AppError(404, 'Alert not found', 'NOT_FOUND');
    }

    if (alert.user_id !== req.user!.id) {
      if (req.user!.role !== 'doctor') {
        throw new AppError(403, 'Forbidden', 'FORBIDDEN');
      }
      await assertDoctorLinkedToPatient(req.user!.id, alert.user_id);
    }

    await query(
      `UPDATE alerts SET acknowledged = TRUE, acknowledged_by = $1, acknowledged_at = NOW() WHERE id = $2`,
      [req.user!.id, id],
    );

    res.json({ ok: true, id });
  }),
);
