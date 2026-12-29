import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import {
  getDoctorPatients,
  linkPatientByInviteCode,
  revokeDoctorPatientLink,
  exportDoctorPatientCsv,
  getDoctorPatientOverview,
  getDoctorPatientReadings,
  addCareNote,
  careNoteSchema,
  getDoctorAlerts,
  getDoctorAuditLogs,
} from '../services/doctor.service.js';

export const doctorRouter = Router();

doctorRouter.use(requireAuth, requireRole('doctor'));

doctorRouter.get(
  '/patients',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const items = await getDoctorPatients(req.user!.id);
    res.json({ items });
  }),
);

doctorRouter.post(
  '/patients/link',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { inviteCode } = z
      .object({ inviteCode: z.string().trim().min(4, 'Enter a valid patient invite code').max(16) })
      .parse(req.body);
    const patient = await linkPatientByInviteCode(req.user!.id, inviteCode);
    res.status(201).json({ patient });
  }),
);

doctorRouter.get(
  '/patients/:patientId/overview',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const period =
      typeof req.query.period === 'string' &&
      ['daily', 'mtd', 'prev_month'].includes(req.query.period)
        ? (req.query.period as 'daily' | 'mtd' | 'prev_month')
        : undefined;
    const data = await getDoctorPatientOverview(req.user!.id, patientId, period);
    res.json(data);
  }),
);

doctorRouter.get(
  '/patients/:patientId/readings',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const data = await getDoctorPatientReadings(
      req.user!.id,
      patientId,
      req.query as Record<string, unknown>,
    );
    res.json(data);
  }),
);

doctorRouter.post(
  '/patients/:patientId/notes',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const input = careNoteSchema.parse(req.body);
    const note = await addCareNote(req.user!.id, patientId, input);
    res.status(201).json({ note });
  }),
);

doctorRouter.get(
  '/alerts',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const items = await getDoctorAlerts(req.user!.id);
    res.json({ items });
  }),
);

doctorRouter.get(
  '/audit',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const items = await getDoctorAuditLogs(req.user!.id);
    res.json({ items });
  }),
);

doctorRouter.delete(
  '/patients/:patientId',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const result = await revokeDoctorPatientLink(req.user!.id, patientId, req.user!.id);
    res.json(result);
  }),
);

doctorRouter.get(
  '/patients/:patientId/export',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const { filename, csv } = await exportDoctorPatientCsv(req.user!.id, patientId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }),
);
