import { Router } from 'express';
import { z } from 'zod';
import {
  getReportSummary,
  getAllPeriodsOverview,
  getHeatmapData,
} from '../services/reports.service.js';
import {
  getMealImpactAnalysis,
  getClinicalInsightsAndAgp,
} from '../services/insights.service.js';
import { getPatientCareNotes } from '../services/doctor.service.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

reportsRouter.get(
  '/overview',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : undefined;
    const overview = await getAllPeriodsOverview(req.user!.id, date, {
      low: req.user!.targetLow,
      high: req.user!.targetHigh,
    });
    res.json(overview);
  }),
);

reportsRouter.get(
  '/summary',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      period: z.enum(['daily', 'mtd', 'prev_month']).default('mtd'),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    });
    const { period, date } = schema.parse(req.query);
    const summary = await getReportSummary(req.user!.id, period, date, {
      low: req.user!.targetLow,
      high: req.user!.targetHigh,
    });
    res.setHeader('X-Cache', summary.cached ? 'HIT' : 'MISS');
    res.json(summary);
  }),
);

reportsRouter.get(
  '/heatmap',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const days = z.coerce.number().int().min(14).max(120).default(60).parse(req.query.days);
    const heatmap = await getHeatmapData(req.user!.id, days);
    res.json(heatmap);
  }),
);

reportsRouter.get(
  '/care-notes',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const notes = await getPatientCareNotes(req.user!.id);
    res.json({ items: notes });
  }),
);

reportsRouter.get(
  '/meal-impact',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await getMealImpactAnalysis(req.user!.id, {
      low: req.user!.targetLow,
      high: req.user!.targetHigh,
    });
    res.json(data);
  }),
);

reportsRouter.get(
  '/insights',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await getClinicalInsightsAndAgp(req.user!.id, {
      low: req.user!.targetLow,
      high: req.user!.targetHigh,
    });
    res.json(data);
  }),
);
