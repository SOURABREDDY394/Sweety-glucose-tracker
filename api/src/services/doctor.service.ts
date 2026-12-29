import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { AppError, writeAuditLog } from '../middleware/error.js';
import { getReportSummary, getAllPeriodsOverview, getHeatmapData, type ReportPeriod } from './reports.service.js';
import { listReadings, listReadingsQuerySchema } from './readings.service.js';
import { z } from 'zod';

export const careNoteSchema = z.object({
  body: z.string().trim().min(3, 'Care note must be at least 3 characters').max(1000),
  severity: z.enum(['info', 'attention', 'urgent']).default('info'),
  readingId: z.string().uuid().optional().nullable(),
});

export async function assertDoctorLinkedToPatient(doctorId: string, patientId: string) {
  const res = await query<{ target_low: number; target_high: number; full_name: string; email: string; unit_preference: string }>(
    `SELECT u.target_low, u.target_high, u.full_name, u.email, u.unit_preference
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.patient_id = $2 AND dp.status = 'active'`,
    [doctorId, patientId],
  );
  if (!res.rows[0]) {
    throw new AppError(403, 'You are not linked to this patient', 'NOT_LINKED');
  }
  return res.rows[0];
}

export async function linkPatientByInviteCode(doctorId: string, inviteCodeRaw: string) {
  const inviteCode = inviteCodeRaw.trim().toUpperCase();
  const patientRes = await query<{ id: string; full_name: string; email: string }>(
    `SELECT id, full_name, email FROM users WHERE invite_code = $1 AND role = 'patient'`,
    [inviteCode],
  );
  const patient = patientRes.rows[0];
  if (!patient) {
    throw new AppError(404, 'No patient found with that invite code', 'INVALID_INVITE_CODE');
  }

  await query(
    `INSERT INTO doctor_patients (id, doctor_id, patient_id, status)
     VALUES ($1, $2, $3, 'active')
     ON CONFLICT (doctor_id, patient_id) DO UPDATE SET status = 'active', linked_at = NOW()`,
    [crypto.randomUUID(), doctorId, patient.id],
  );

  await writeAuditLog({
    actorId: doctorId,
    targetUserId: patient.id,
    action: 'doctor.patient_linked',
    metadata: { inviteCode },
  });

  return patient;
}

export async function getDoctorPatients(doctorId: string) {
  const res = await query<{
    id: string;
    full_name: string;
    email: string;
    invite_code: string | null;
    unit_preference: string;
    target_low: number;
    target_high: number;
    linked_at: string | Date;
    reading_count: string;
    avg_30d: string | null;
    min_30d: string | null;
    max_30d: string | null;
    open_alerts: string;
    latest_value: number | null;
    latest_date: string | Date | null;
    latest_slot: string | null;
  }>(
    `SELECT
       u.id,
       u.full_name,
       u.email,
       u.invite_code,
       u.unit_preference,
       u.target_low,
       u.target_high,
       dp.linked_at,
       (SELECT COUNT(*)::text FROM glucose_readings gr WHERE gr.user_id = u.id) AS reading_count,
       (SELECT ROUND(AVG(gr.value_mgdl)::numeric, 1)::text FROM glucose_readings gr WHERE gr.user_id = u.id AND gr.reading_date >= CURRENT_DATE - INTERVAL '30 days') AS avg_30d,
       (SELECT MIN(gr.value_mgdl)::text FROM glucose_readings gr WHERE gr.user_id = u.id AND gr.reading_date >= CURRENT_DATE - INTERVAL '30 days') AS min_30d,
       (SELECT MAX(gr.value_mgdl)::text FROM glucose_readings gr WHERE gr.user_id = u.id AND gr.reading_date >= CURRENT_DATE - INTERVAL '30 days') AS max_30d,
       (SELECT COUNT(*)::text FROM alerts a WHERE a.user_id = u.id AND a.acknowledged = FALSE) AS open_alerts,
       (SELECT gr.value_mgdl FROM glucose_readings gr WHERE gr.user_id = u.id ORDER BY gr.reading_date DESC, gr.recorded_at DESC LIMIT 1) AS latest_value,
       (SELECT gr.reading_date FROM glucose_readings gr WHERE gr.user_id = u.id ORDER BY gr.reading_date DESC, gr.recorded_at DESC LIMIT 1) AS latest_date,
       (SELECT gr.slot FROM glucose_readings gr WHERE gr.user_id = u.id ORDER BY gr.reading_date DESC, gr.recorded_at DESC LIMIT 1) AS latest_slot
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.status = 'active'
     ORDER BY (SELECT COUNT(*) FROM alerts a WHERE a.user_id = u.id AND a.acknowledged = FALSE) DESC, u.full_name ASC`,
    [doctorId],
  );

  return res.rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    email: r.email,
    inviteCode: r.invite_code,
    unitPreference: r.unit_preference,
    targetLow: r.target_low,
    targetHigh: r.target_high,
    linkedAt: r.linked_at instanceof Date ? r.linked_at.toISOString() : String(r.linked_at),
    totalReadings: Number(r.reading_count),
    avg30d: r.avg_30d !== null ? Number(r.avg_30d) : null,
    min30d: r.min_30d !== null ? Number(r.min_30d) : null,
    max30d: r.max_30d !== null ? Number(r.max_30d) : null,
    openAlerts: Number(r.open_alerts),
    latestReading:
      r.latest_value !== null
        ? {
            valueMgdl: Number(r.latest_value),
            date:
              r.latest_date instanceof Date
                ? r.latest_date.toISOString().slice(0, 10)
                : String(r.latest_date).slice(0, 10),
            slot: r.latest_slot,
          }
        : null,
  }));
}

export async function getDoctorPatientOverview(doctorId: string, patientId: string, period?: ReportPeriod) {
  const patient = await assertDoctorLinkedToPatient(doctorId, patientId);
  const thresholds = { low: patient.target_low, high: patient.target_high };

  const [overview, heatmap, notes] = await Promise.all([
    period
      ? getReportSummary(patientId, period, undefined, thresholds).then((s) => ({ [period]: s }))
      : getAllPeriodsOverview(patientId, undefined, thresholds),
    getHeatmapData(patientId, 60),
    getPatientCareNotes(patientId),
  ]);

  await writeAuditLog({
    actorId: doctorId,
    targetUserId: patientId,
    action: 'doctor.viewed_patient',
    metadata: { period: period ?? 'overview' },
  });

  return {
    patient: {
      id: patientId,
      fullName: patient.full_name,
      email: patient.email,
      unitPreference: patient.unit_preference,
      targetLow: patient.target_low,
      targetHigh: patient.target_high,
    },
    reports: overview,
    heatmap,
    notes,
  };
}

export async function getDoctorPatientReadings(
  doctorId: string,
  patientId: string,
  rawQuery: Record<string, unknown>,
) {
  const patient = await assertDoctorLinkedToPatient(doctorId, patientId);
  const parsed = listReadingsQuerySchema.parse(rawQuery);
  return listReadings(patientId, parsed, { low: patient.target_low, high: patient.target_high });
}

export async function getPatientCareNotes(patientId: string) {
  const res = await query<{
    id: string;
    doctor_id: string;
    doctor_name: string;
    specialty: string | null;
    reading_id: string | null;
    body: string;
    severity: 'info' | 'attention' | 'urgent';
    created_at: string | Date;
  }>(
    `SELECT cn.id, cn.doctor_id, u.full_name AS doctor_name, u.specialty, cn.reading_id, cn.body, cn.severity, cn.created_at
     FROM care_notes cn
     JOIN users u ON u.id = cn.doctor_id
     WHERE cn.patient_id = $1
     ORDER BY cn.created_at DESC`,
    [patientId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    doctorId: r.doctor_id,
    doctorName: r.doctor_name,
    specialty: r.specialty,
    readingId: r.reading_id,
    body: r.body,
    severity: r.severity,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}

export async function addCareNote(
  doctorId: string,
  patientId: string,
  input: z.infer<typeof careNoteSchema>,
) {
  await assertDoctorLinkedToPatient(doctorId, patientId);
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO care_notes (id, doctor_id, patient_id, reading_id, body, severity)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, doctorId, patientId, input.readingId ?? null, input.body, input.severity],
  );
  await writeAuditLog({
    actorId: doctorId,
    targetUserId: patientId,
    action: 'doctor.care_note_added',
    metadata: { noteId: id, severity: input.severity },
  });
  const notes = await getPatientCareNotes(patientId);
  return notes.find((n) => n.id === id) ?? notes[0];
}

export async function getDoctorAlerts(doctorId: string) {
  const res = await query<{
    id: string;
    user_id: string;
    patient_name: string;
    reading_id: string | null;
    severity: string;
    value_mgdl: number;
    message: string;
    acknowledged: boolean;
    created_at: string | Date;
  }>(
    `SELECT a.id, a.user_id, u.full_name AS patient_name, a.reading_id, a.severity, a.value_mgdl, a.message, a.acknowledged, a.created_at
     FROM alerts a
     JOIN doctor_patients dp ON dp.patient_id = a.user_id AND dp.doctor_id = $1 AND dp.status = 'active'
     JOIN users u ON u.id = a.user_id
     ORDER BY a.acknowledged ASC, a.created_at DESC
     LIMIT 60`,
    [doctorId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    patientId: r.user_id,
    patientName: r.patient_name,
    readingId: r.reading_id,
    severity: r.severity,
    valueMgdl: Number(r.value_mgdl),
    message: r.message,
    acknowledged: r.acknowledged,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}

export async function getPatientDoctors(patientId: string) {
  const res = await query<{
    id: string;
    full_name: string;
    email: string;
    specialty: string | null;
    linked_at: string | Date;
  }>(
    `SELECT u.id, u.full_name, u.email, u.specialty, dp.linked_at
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.doctor_id
     WHERE dp.patient_id = $1 AND dp.status = 'active'
     ORDER BY dp.linked_at DESC`,
    [patientId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    email: r.email,
    specialty: r.specialty,
    linkedAt: r.linked_at instanceof Date ? r.linked_at.toISOString() : String(r.linked_at),
  }));
}

export async function getDoctorAuditLogs(doctorId: string) {
  const res = await query<{
    id: string;
    action: string;
    actor_name: string | null;
    target_name: string | null;
    metadata: Record<string, unknown>;
    created_at: string | Date;
  }>(
    `SELECT al.id, al.action, actor.full_name AS actor_name, target.full_name AS target_name, al.metadata, al.created_at
     FROM audit_logs al
     LEFT JOIN users actor ON actor.id = al.actor_id
     LEFT JOIN users target ON target.id = al.target_user_id
     WHERE al.actor_id = $1
        OR al.target_user_id IN (
          SELECT patient_id FROM doctor_patients WHERE doctor_id = $1 AND status = 'active'
        )
     ORDER BY al.created_at DESC
     LIMIT 50`,
    [doctorId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    action: r.action,
    actorName: r.actor_name,
    targetName: r.target_name,
    metadata: r.metadata,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}

export async function revokeDoctorPatientLink(
  doctorId: string,
  patientId: string,
  actorId: string,
) {
  const res = await query(
    `UPDATE doctor_patients SET status = 'revoked'
     WHERE doctor_id = $1 AND patient_id = $2 AND status = 'active'
     RETURNING id`,
    [doctorId, patientId],
  );
  if (res.rowCount === 0) {
    throw new AppError(404, 'Active doctor-patient link not found', 'NOT_FOUND');
  }
  await writeAuditLog({
    actorId,
    targetUserId: patientId,
    action: 'doctor.patient_unlinked',
    metadata: { doctorId },
  });
  return { unlinked: true };
}

export async function exportDoctorPatientCsv(doctorId: string, patientId: string) {
  const patient = await assertDoctorLinkedToPatient(doctorId, patientId);
  const res = await query<{
    reading_date: string | Date;
    slot: string;
    value_mgdl: number;
    meal_tag: string | null;
    notes: string | null;
    recorded_at: string | Date;
  }>(
    `SELECT reading_date, slot, value_mgdl, meal_tag, notes, recorded_at
     FROM glucose_readings WHERE user_id = $1
     ORDER BY reading_date DESC, recorded_at DESC`,
    [patientId],
  );
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const header = 'date,slot,value_mgdl,value_mmol_l,meal_tag,notes,recorded_at';
  const lines = res.rows.map((r) => {
    const d = r.reading_date instanceof Date ? r.reading_date.toISOString().slice(0, 10) : String(r.reading_date).slice(0, 10);
    const mmol = (Number(r.value_mgdl) / 18.0182).toFixed(1);
    const ts = r.recorded_at instanceof Date ? r.recorded_at.toISOString() : String(r.recorded_at);
    return [esc(d), esc(r.slot), esc(r.value_mgdl), esc(mmol), esc(r.meal_tag), esc(r.notes), esc(ts)].join(',');
  });
  await writeAuditLog({
    actorId: doctorId,
    targetUserId: patientId,
    action: 'doctor.exported_csv',
    metadata: { rows: res.rows.length },
  });
  const slug = patient.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    filename: `sweety-${slug}-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: [`# Patient: ${patient.full_name} (${patient.email}) | Rows: ${res.rows.length}`, header, ...lines].join('\n'),
  };
}
