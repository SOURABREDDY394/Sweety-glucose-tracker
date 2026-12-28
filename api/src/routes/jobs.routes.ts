import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import {
  createExportJobRecord,
  listExportJobs,
} from '../services/exports.service.js';
import { enqueueExportJob, enqueueDailyDigest, getQueueTelemetry } from '../queues/queues.js';
import { query } from '../config/db.js';

export const jobsRouter = Router();

jobsRouter.use(requireAuth);

jobsRouter.get(
  '/queues/status',
  asyncHandler(async (_req, res) => {
    const telemetry = await getQueueTelemetry();
    res.json(telemetry);
  }),
);

jobsRouter.post(
  '/exports',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      format: z.enum(['csv', 'json']).default('csv'),
      period: z.enum(['daily', 'mtd', 'prev_month', 'all']).default('mtd'),
    });
    const input = schema.parse(req.body ?? {});
    const jobRecord = await createExportJobRecord(req.user!.id, input.format, input.period);
    const dispatch = await enqueueExportJob(jobRecord.id);
    res.status(202).json({ job: jobRecord, dispatch });
  }),
);

jobsRouter.get(
  '/exports',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const items = await listExportJobs(req.user!.id);
    res.json({ items });
  }),
);

jobsRouter.get(
  '/exports/:id/download',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await query<{
      user_id: string;
      format: string;
      filename: string;
      status: string;
      payload: string | null;
    }>(
      `SELECT user_id, format, filename, status, payload FROM export_jobs WHERE id = $1`,
      [id],
    );
    const job = result.rows[0];
    if (!job || job.user_id !== req.user!.id) {
      throw new AppError(404, 'Export job not found', 'NOT_FOUND');
    }
    if (job.status !== 'completed' || !job.payload) {
      throw new AppError(409, 'Export is still processing. Please retry shortly.', 'EXPORT_PENDING');
    }
    res.setHeader(
      'Content-Type',
      job.format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${job.filename}"`);
    res.send(job.payload);
  }),
);

jobsRouter.post(
  '/digests',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const dispatch = await enqueueDailyDigest(req.user!.id);
    res.status(202).json({ ok: true, message: 'Daily digest job queued', dispatch });
  }),
);
