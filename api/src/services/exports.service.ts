import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { SLOT_META, type Slot } from './readings.service.js';
import { computeStats, resolvePeriodRange, type ReportPeriod } from './reports.service.js';

export type ExportPeriod = ReportPeriod | 'all';
export type ExportFormat = 'csv' | 'json';

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function createExportJobRecord(userId: string, format: ExportFormat, period: ExportPeriod) {
  const id = crypto.randomUUID();
  const filename = `sweety-${period}-${new Date().toISOString().slice(0, 10)}.${format}`;
  await query(
    `INSERT INTO export_jobs (id, user_id, format, period, status, filename)
     VALUES ($1, $2, $3, $4, 'queued', $5)`,
    [id, userId, format, period, filename],
  );
  return { id, filename, format, period, status: 'queued' as const };
}

export async function processExportJob(exportJobId: string) {
  await query(`UPDATE export_jobs SET status = 'processing' WHERE id = $1`, [exportJobId]);

  try {
    const jobRes = await query<{
      id: string;
      user_id: string;
      format: ExportFormat;
      period: ExportPeriod;
      filename: string;
    }>(`SELECT id, user_id, format, period, filename FROM export_jobs WHERE id = $1`, [exportJobId]);

    const job = jobRes.rows[0];
    if (!job) return;

    const userRes = await query<{ full_name: string; email: string; target_low: number; target_high: number }>(
      `SELECT full_name, email, target_low, target_high FROM users WHERE id = $1`,
      [job.user_id],
    );
    const user = userRes.rows[0];

    let rowsRes;
    if (job.period === 'all') {
      rowsRes = await query<{
        reading_date: string | Date;
        slot: Slot;
        value_mgdl: number;
        meal_tag: string | null;
        notes: string | null;
        recorded_at: string | Date;
      }>(
        `SELECT reading_date, slot, value_mgdl, meal_tag, notes, recorded_at
         FROM glucose_readings WHERE user_id = $1
         ORDER BY reading_date DESC, recorded_at DESC`,
        [job.user_id],
      );
    } else {
      const range = resolvePeriodRange(job.period);
      rowsRes = await query<{
        reading_date: string | Date;
        slot: Slot;
        value_mgdl: number;
        meal_tag: string | null;
        notes: string | null;
        recorded_at: string | Date;
      }>(
        `SELECT reading_date, slot, value_mgdl, meal_tag, notes, recorded_at
         FROM glucose_readings
         WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
         ORDER BY reading_date DESC, recorded_at DESC`,
        [job.user_id, range.from, range.to],
      );
    }

    const rows = rowsRes.rows.map((r) => ({
      date: r.reading_date instanceof Date ? r.reading_date.toISOString().slice(0, 10) : String(r.reading_date).slice(0, 10),
      slot: r.slot,
      slotLabel: SLOT_META[r.slot].label,
      valueMgdl: Number(r.value_mgdl),
      valueMmolL: Math.round((Number(r.value_mgdl) / 18.0182) * 10) / 10,
      mealTag: r.meal_tag ?? '',
      notes: r.notes ?? '',
      recordedAt: r.recorded_at instanceof Date ? r.recorded_at.toISOString() : String(r.recorded_at),
    }));

    const stats = computeStats(
      rows.map((r) => r.valueMgdl),
      user?.target_low ?? 70,
      user?.target_high ?? 180,
    );

    let payload: string;
    if (job.format === 'csv') {
      const header = ['date', 'slot', 'slot_label', 'value_mgdl', 'value_mmol_l', 'meal_tag', 'notes', 'recorded_at'].join(',');
      const lines = rows.map((r) =>
        [
          escapeCsv(r.date),
          escapeCsv(r.slot),
          escapeCsv(r.slotLabel),
          escapeCsv(r.valueMgdl),
          escapeCsv(r.valueMmolL),
          escapeCsv(r.mealTag),
          escapeCsv(r.notes),
          escapeCsv(r.recordedAt),
        ].join(','),
      );
      const summaryComment = `# Sweety Glucose Report (${job.period}) | Patient: ${user?.full_name ?? 'N/A'} | Count: ${stats.count} | Avg: ${stats.average ?? 'N/A'} mg/dL | Low: ${stats.lowest ?? 'N/A'} | High: ${stats.highest ?? 'N/A'} | eA1C(GMI): ${stats.estimatedA1c ?? 'N/A'}%`;
      payload = [summaryComment, header, ...lines].join('\n');
    } else {
      payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          patient: user?.full_name,
          period: job.period,
          summary: stats,
          readings: rows,
        },
        null,
        2,
      );
    }

    await query(
      `UPDATE export_jobs
       SET status = 'completed', row_count = $1, payload = $2, completed_at = NOW()
       WHERE id = $3`,
      [rows.length, payload, exportJobId],
    );
  } catch (err) {
    await query(
      `UPDATE export_jobs SET status = 'failed', error_message = $1 WHERE id = $2`,
      [err instanceof Error ? err.message : 'Export failed', exportJobId],
    );
  }
}

export async function listExportJobs(userId: string) {
  const res = await query<{
    id: string;
    bull_job_id: string | null;
    format: ExportFormat;
    period: ExportPeriod;
    status: string;
    filename: string;
    row_count: number;
    error_message: string | null;
    created_at: string | Date;
    completed_at: string | Date | null;
  }>(
    `SELECT id, bull_job_id, format, period, status, filename, row_count, error_message, created_at, completed_at
     FROM export_jobs WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 25`,
    [userId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    bullJobId: r.bull_job_id,
    format: r.format,
    period: r.period,
    status: r.status,
    filename: r.filename,
    rowCount: r.row_count,
    errorMessage: r.error_message,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    completedAt: r.completed_at
      ? r.completed_at instanceof Date
        ? r.completed_at.toISOString()
        : String(r.completed_at)
      : null,
  }));
}
