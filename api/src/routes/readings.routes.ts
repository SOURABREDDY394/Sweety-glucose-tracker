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
