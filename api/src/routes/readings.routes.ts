import { Router } from 'express';
import { z } from 'zod';
import {
  createReadingSchema,
  updateReadingSchema,
  listReadingsQuerySchema,
  listReadings,
  getReadingsForDate,
  createReading,
  updateReading,
  deleteReading,
  todayIsoDate,
} from '../services/readings.service.js';
import { enqueueGlucoseAlert } from '../queues/queues.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';

export const readingsRouter = Router();

readingsRouter.use(requireAuth);

readingsRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = listReadingsQuerySchema.parse(req.query);
    const result = await listReadings(req.user!.id, parsed, {
      low: req.user!.targetLow,
      high: req.user!.targetHigh,
    });
    res.json(result);
  }),
);

readingsRouter.get(
  '/today',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : todayIsoDate();
    const result = await getReadingsForDate(req.user!.id, dateParam);
    res.json(result);
  }),
);

readingsRouter.post(
  '/',
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = createReadingSchema.parse(req.body);
    const reading = await createReading(req.user!.id, input, async (payload) => {
      await enqueueGlucoseAlert(payload);
    });
    res.status(201).json({ reading });
  }),
);

readingsRouter.put(
  '/:id',
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = z.string().uuid('Invalid reading ID').parse(req.params.id);
    const input = updateReadingSchema.parse(req.body);
    const reading = await updateReading(req.user!.id, id, input, async (payload) => {
      await enqueueGlucoseAlert(payload);
    });
    res.json({ reading });
  }),
);

readingsRouter.delete(
  '/:id',
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const idParsed = z.string().uuid().safeParse(req.params.id);
    if (!idParsed.success) {
      throw new AppError(400, 'Invalid reading ID', 'INVALID_ID');
    }
    const result = await deleteReading(req.user!.id, idParsed.data);
    res.json(result);
  }),
);

/**
 * Bulk import readings from CSV/parsed rows with strict validation
 * (40–600 mg/dL, no future dates, skip existing duplicate slots gracefully).
 */
readingsRouter.post(
  '/import',
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const bodySchema = z.object({
      rows: z
        .array(
          z.object({
            readingDate: z.string(),
            slot: z.string(),
            valueMgdl: z.union([z.number(), z.string()]),
            mealTag: z.string().optional().nullable(),
            notes: z.string().optional().nullable(),
          }),
        )
        .min(1, 'Provide at least one row to import')
        .max(200, 'Maximum 200 rows per import batch'),
    });
    const { rows } = bodySchema.parse(req.body);
    let inserted = 0;
    let skipped = 0;
    const errors: Array<{ row: number; message: string }> = [];

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i];
      const parsed = createReadingSchema.safeParse({
        readingDate: raw.readingDate.trim(),
        slot: raw.slot.trim().toLowerCase(),
        valueMgdl: raw.valueMgdl,
        mealTag: raw.mealTag?.trim() || null,
        notes: raw.notes?.trim() || null,
      });
      if (!parsed.success) {
        errors.push({ row: i + 1, message: parsed.error.issues[0]?.message ?? 'Invalid row' });
        continue;
      }
      try {
        await createReading(req.user!.id, parsed.data, async (payload) => {
          await enqueueGlucoseAlert(payload);
        });
        inserted += 1;
      } catch (err) {
        if (err instanceof AppError && err.code === 'DUPLICATE_SLOT') {
          skipped += 1;
        } else {
          errors.push({ row: i + 1, message: err instanceof Error ? err.message : 'Insert failed' });
        }
      }
    }

    res.status(201).json({ inserted, skipped, errors, total: rows.length });
  }),
);
