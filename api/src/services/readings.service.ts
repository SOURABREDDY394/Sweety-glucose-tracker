import crypto from 'node:crypto';
import { z } from 'zod';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { invalidateUserReportCache } from '../config/redis.js';
import { AppError, writeAuditLog } from '../middleware/error.js';

export const SLOTS = ['fasting', 'breakfast', 'lunch', 'dinner'] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_META: Record<Slot, { label: string; shortLabel: string; window: string; order: number }> = {
  fasting: { label: 'Fasting', shortLabel: 'FAST', window: 'Before breakfast (6–9 AM)', order: 1 },
  breakfast: { label: 'After Breakfast', shortLabel: 'BKFT', window: '2 hrs post-breakfast', order: 2 },
  lunch: { label: 'After Lunch', shortLabel: 'LNCH', window: '2 hrs post-lunch', order: 3 },
  dinner: { label: 'After Dinner', shortLabel: 'DINR', window: '2 hrs post-dinner', order: 4 },
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isFutureDate(dateStr: string, now: Date = new Date()): boolean {
  // Compare lexicographically against server's max UTC+14 tolerance? Better:
  // Allow client's current local date if within ±14h of server, strictly reject anything beyond tomorrow UTC or past user's local today.
  const todayLocal = todayIsoDate(now);
  const utcToday = now.toISOString().slice(0, 10);
  const maxAllowed = todayLocal > utcToday ? todayLocal : utcToday;
  return dateStr > maxAllowed;
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const readingDateSchema = z
  .string()
  .regex(DATE_REGEX, 'Date must be formatted as YYYY-MM-DD')
  .refine((v) => isValidCalendarDate(v), 'Enter a valid calendar date')
  .refine((v) => !isFutureDate(v), 'Future dates are not allowed for glucose readings');

export const glucoseValueSchema = z
  .coerce
  .number({ invalid_type_error: 'Glucose value must be a number' })
  .int('Glucose value must be a whole number (mg/dL)')
  .min(40, 'Glucose value must be at least 40 mg/dL')
  .max(600, 'Glucose value cannot exceed 600 mg/dL');

export const recordedAtSchema = z
  .string()
  .datetime({ offset: true, message: 'recordedAt must be a valid ISO timestamp' })
  .refine(
    (v) => new Date(v).getTime() <= Date.now() + 60_000, // 60s clock-skew grace
    'Future timestamps are not allowed',
  )
  .optional();

export const createReadingSchema = z.object({
  readingDate: readingDateSchema,
  slot: z.enum(SLOTS, { errorMap: () => ({ message: 'Slot must be fasting, breakfast, lunch, or dinner' }) }),
  valueMgdl: glucoseValueSchema,
  notes: z.string().trim().max(400, 'Notes cannot exceed 400 characters').optional().nullable(),
  mealTag: z.string().trim().max(60, 'Meal tag cannot exceed 60 characters').optional().nullable(),
  recordedAt: recordedAtSchema,
});

export const updateReadingSchema = z
  .object({
    readingDate: readingDateSchema.optional(),
    slot: z.enum(SLOTS).optional(),
    valueMgdl: glucoseValueSchema.optional(),
    notes: z.string().trim().max(400).optional().nullable(),
    mealTag: z.string().trim().max(60).optional().nullable(),
    recordedAt: recordedAtSchema,
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one field to update' });

export const listReadingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  cursor: z.string().trim().max(200).optional(),
  slot: z.enum([...SLOTS, 'all']).default('all'),
  from: z.string().regex(DATE_REGEX).optional(),
  to: z.string().regex(DATE_REGEX).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['date', 'value', 'slot']).default('date'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  status: z.enum(['all', 'low', 'in_range', 'high']).default('all'),
});

interface ReadingsCursor {
  d: string;
  r: number;
  id: string;
}

function encodeCursor(c: ReadingsCursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}

function decodeCursor(raw?: string): ReadingsCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<ReadingsCursor>;
    if (
      typeof parsed.d === 'string' &&
      DATE_REGEX.test(parsed.d) &&
      typeof parsed.r === 'number' &&
      Number.isInteger(parsed.r) &&
      parsed.r >= 1 &&
      parsed.r <= 4 &&
      typeof parsed.id === 'string' &&
      parsed.id.length > 0
    ) {
      return { d: parsed.d, r: parsed.r, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export interface ReadingDto {
  id: string;
  userId: string;
  readingDate: string;
  slot: Slot;
  valueMgdl: number;
  notes: string | null;
  mealTag: string | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
}

function normalizeDate(v: string | Date): string {
  if (typeof v === 'string') return v.slice(0, 10);
  return todayIsoDate(v);
}

function mapReading(row: {
  id: string;
  user_id: string;
  reading_date: string | Date;
  slot: Slot;
  value_mgdl: number;
  notes: string | null;
  meal_tag: string | null;
  recorded_at: string | Date;
  created_at: string | Date;
  updated_at: string | Date;
}): ReadingDto {
  return {
    id: row.id,
    userId: row.user_id,
    readingDate: normalizeDate(row.reading_date),
    slot: row.slot,
    valueMgdl: Number(row.value_mgdl),
    notes: row.notes,
    mealTag: row.meal_tag,
    recordedAt: row.recorded_at instanceof Date ? row.recorded_at.toISOString() : String(row.recorded_at),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export async function listReadings(
  userId: string,
  params: z.infer<typeof listReadingsQuerySchema>,
  thresholds: { low: number; high: number } = { low: 70, high: 180 },
) {
  const conditions: string[] = ['user_id = $1'];
  const values: unknown[] = [userId];
  let idx = 2;

  if (params.slot !== 'all') {
    conditions.push(`slot = $${idx++}`);
    values.push(params.slot);
  }
  if (params.from) {
    conditions.push(`reading_date >= $${idx++}`);
    values.push(params.from);
  }
  if (params.to) {
    conditions.push(`reading_date <= $${idx++}`);
    values.push(params.to);
  }
  if (params.search && params.search.length > 0) {
    conditions.push(
      `(COALESCE(notes, '') ILIKE $${idx} OR COALESCE(meal_tag, '') ILIKE $${idx} OR slot ILIKE $${idx})`,
    );
    values.push(`%${params.search}%`);
    idx += 1;
  }
  if (params.status === 'low') {
    conditions.push(`value_mgdl < $${idx++}`);
    values.push(thresholds.low);
  } else if (params.status === 'high') {
    conditions.push(`value_mgdl > $${idx++}`);
    values.push(thresholds.high);
  } else if (params.status === 'in_range') {
    conditions.push(`value_mgdl BETWEEN $${idx++} AND $${idx++}`);
    values.push(thresholds.low, thresholds.high);
  }

  const where = conditions.join(' AND ');
  const dir = params.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const slotRankSql = `CASE slot WHEN 'fasting' THEN 1 WHEN 'breakfast' THEN 2 WHEN 'lunch' THEN 3 WHEN 'dinner' THEN 4 END`;

  let orderExpr = `reading_date ${dir}, ${slotRankSql} ${dir}, id ${dir}`;
  if (params.sortBy === 'value') {
    orderExpr = `value_mgdl ${dir}, reading_date DESC, id DESC`;
  } else if (params.sortBy === 'slot') {
    orderExpr = `${slotRankSql} ${dir}, reading_date DESC, id DESC`;
  }

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM glucose_readings WHERE ${where}`,
    values,
  );
  const total = Number(countRes.rows[0]?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / params.limit));

  const decodedCursor = params.sortBy === 'date' ? decodeCursor(params.cursor) : null;
  const pageConditions = [...conditions];
  const pageValues = [...values];
  let pageIdx = idx;
  let offsetClause = '';

  if (decodedCursor) {
    const cmp = params.sortOrder === 'asc' ? '>' : '<';
    pageConditions.push(
      `(reading_date, ${slotRankSql}, id) ${cmp} ($${pageIdx++}::date, $${pageIdx++}::int, $${pageIdx++}::uuid)`,
    );
    pageValues.push(decodedCursor.d, decodedCursor.r, decodedCursor.id);
  } else {
    const offset = (params.page - 1) * params.limit;
    offsetClause = `OFFSET $${pageIdx + 1}`;
    pageValues.push(params.limit, offset);
  }

  const pageWhere = pageConditions.join(' AND ');
  const fetchLimit = decodedCursor ? params.limit + 1 : params.limit;
  const finalValues = decodedCursor ? [...pageValues, fetchLimit] : pageValues;

  const dataRes = await query(
    `SELECT id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at, created_at, updated_at
     FROM glucose_readings
     WHERE ${pageWhere}
     ORDER BY ${orderExpr}
     LIMIT $${pageIdx} ${offsetClause}`,
    finalValues,
  );

  const hasMoreCursor = decodedCursor ? dataRes.rows.length > params.limit : false;
  const rawItems = hasMoreCursor ? dataRes.rows.slice(0, params.limit) : dataRes.rows;
  const mappedItems = rawItems.map((r) => mapReading(r as Parameters<typeof mapReading>[0]));

  const last = mappedItems[mappedItems.length - 1];
  const hasNext = decodedCursor ? hasMoreCursor : params.page < totalPages;
  const nextCursor =
    params.sortBy === 'date' && hasNext && last
      ? encodeCursor({ d: last.readingDate, r: SLOT_META[last.slot].order, id: last.id })
      : null;

  return {
    items: mappedItems,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages,
      hasNext,
      hasPrev: decodedCursor ? true : params.page > 1,
      nextCursor,
      mode: decodedCursor ? 'cursor' : 'offset',
    },
  };
}

export async function getReadingsForDate(userId: string, dateStr: string) {
  const res = await query(
    `SELECT id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at, created_at, updated_at
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date = $2
     ORDER BY CASE slot WHEN 'fasting' THEN 1 WHEN 'breakfast' THEN 2 WHEN 'lunch' THEN 3 WHEN 'dinner' THEN 4 END ASC`,
    [userId, dateStr],
  );
  const readings = res.rows.map((r) => mapReading(r as Parameters<typeof mapReading>[0]));
  const bySlot: Record<Slot, ReadingDto | null> = {
    fasting: null,
    breakfast: null,
    lunch: null,
    dinner: null,
  };
  for (const r of readings) {
    bySlot[r.slot] = r;
  }
  return {
    date: dateStr,
    completedCount: readings.length,
    totalSlots: 4,
    slots: bySlot,
    items: readings,
  };
}

export async function createReading(
  userId: string,
  input: z.infer<typeof createReadingSchema>,
  enqueueAlert?: (payload: {
    userId: string;
    readingId: string;
    valueMgdl: number;
    slot: Slot;
    readingDate: string;
  }) => Promise<void>,
) {
  // Check friendly duplicate before insert (Postgres UNIQUE constraint also guarantees atomicity)
  const dup = await query(
    `SELECT id FROM glucose_readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3`,
    [userId, input.readingDate, input.slot],
  );
  if (dup.rows.length > 0) {
    throw new AppError(
      409,
      `You already logged ${SLOT_META[input.slot].label} on ${input.readingDate}. Only one reading per slot per day is allowed.`,
      'DUPLICATE_SLOT',
      { existingId: (dup.rows[0] as { id: string }).id },
    );
  }

  const id = crypto.randomUUID();
  const recordedAt = input.recordedAt ?? new Date().toISOString();

  const res = await query(
    `INSERT INTO glucose_readings (id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at, created_at, updated_at`,
    [
      id,
      userId,
      input.readingDate,
      input.slot,
      input.valueMgdl,
      input.notes || null,
      input.mealTag || null,
      recordedAt,
    ],
  );

  const created = mapReading(res.rows[0] as Parameters<typeof mapReading>[0]);
  await invalidateUserReportCache(userId);
  await writeAuditLog({
    actorId: userId,
    targetUserId: userId,
    action: 'reading.created',
    metadata: { readingId: created.id, slot: created.slot, valueMgdl: created.valueMgdl },
  });

  // Trigger abnormal glucose alert job (BullMQ or direct DB fallback)
  if (created.valueMgdl < env.ALERT_LOW_THRESHOLD || created.valueMgdl > env.ALERT_HIGH_THRESHOLD) {
    if (enqueueAlert) {
      await enqueueAlert({
        userId,
        readingId: created.id,
        valueMgdl: created.valueMgdl,
        slot: created.slot,
        readingDate: created.readingDate,
      });
    } else {
      await createAlertRecord({
        userId,
        readingId: created.id,
        valueMgdl: created.valueMgdl,
        slot: created.slot,
        readingDate: created.readingDate,
      });
    }
  }

  return created;
}

export async function updateReading(
  userId: string,
  readingId: string,
  input: z.infer<typeof updateReadingSchema>,
  enqueueAlert?: (payload: {
    userId: string;
    readingId: string;
    valueMgdl: number;
    slot: Slot;
    readingDate: string;
  }) => Promise<void>,
) {
  const existingRes = await query(
    `SELECT id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at, created_at, updated_at
     FROM glucose_readings WHERE id = $1 AND user_id = $2`,
    [readingId, userId],
  );
  const existing = existingRes.rows[0] as Parameters<typeof mapReading>[0] | undefined;
  if (!existing) {
    throw new AppError(404, 'Reading not found', 'NOT_FOUND');
  }

  const nextDate = input.readingDate ?? normalizeDate(existing.reading_date);
  const nextSlot = input.slot ?? existing.slot;
  const nextValue = input.valueMgdl ?? Number(existing.value_mgdl);
  const nextNotes = input.notes !== undefined ? input.notes || null : existing.notes;
  const nextMealTag = input.mealTag !== undefined ? input.mealTag || null : existing.meal_tag;
  const nextRecordedAt =
    input.recordedAt ??
    (existing.recorded_at instanceof Date ? existing.recorded_at.toISOString() : String(existing.recorded_at));

  const res = await query(
    `UPDATE glucose_readings
     SET reading_date = $1, slot = $2, value_mgdl = $3, notes = $4, meal_tag = $5, recorded_at = $6, updated_at = NOW()
     WHERE id = $7 AND user_id = $8
     RETURNING id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at, created_at, updated_at`,
    [nextDate, nextSlot, nextValue, nextNotes, nextMealTag, nextRecordedAt, readingId, userId],
  );

  const updated = mapReading(res.rows[0] as Parameters<typeof mapReading>[0]);
  await invalidateUserReportCache(userId);
  await writeAuditLog({
    actorId: userId,
    targetUserId: userId,
    action: 'reading.updated',
    metadata: { readingId: updated.id, slot: updated.slot, valueMgdl: updated.valueMgdl },
  });

  if (updated.valueMgdl < env.ALERT_LOW_THRESHOLD || updated.valueMgdl > env.ALERT_HIGH_THRESHOLD) {
    if (enqueueAlert) {
      await enqueueAlert({
        userId,
        readingId: updated.id,
        valueMgdl: updated.valueMgdl,
        slot: updated.slot,
        readingDate: updated.readingDate,
      });
    } else {
      await createAlertRecord({
        userId,
        readingId: updated.id,
        valueMgdl: updated.valueMgdl,
        slot: updated.slot,
        readingDate: updated.readingDate,
      });
    }
  }

  return updated;
}

export async function deleteReading(userId: string, readingId: string) {
  const res = await query(
    `DELETE FROM glucose_readings WHERE id = $1 AND user_id = $2 RETURNING id, reading_date, slot`,
    [readingId, userId],
  );
  if (res.rowCount === 0) {
    throw new AppError(404, 'Reading not found', 'NOT_FOUND');
  }
  await invalidateUserReportCache(userId);
  await writeAuditLog({
    actorId: userId,
    targetUserId: userId,
    action: 'reading.deleted',
    metadata: { readingId },
  });
  return { deleted: true, id: readingId };
}

export async function createAlertRecord(payload: {
  userId: string;
  readingId: string;
  valueMgdl: number;
  slot: Slot;
  readingDate: string;
}) {
  const isLow = payload.valueMgdl < env.ALERT_LOW_THRESHOLD;
  const severity = isLow
    ? payload.valueMgdl < 54
      ? 'critical_low'
      : 'low'
    : payload.valueMgdl > 300
      ? 'critical_high'
      : 'high';

  const message = isLow
    ? `Hypoglycemia alert: ${payload.valueMgdl} mg/dL logged at ${SLOT_META[payload.slot].label} on ${payload.readingDate}.`
    : `Hyperglycemia alert: ${payload.valueMgdl} mg/dL logged at ${SLOT_META[payload.slot].label} on ${payload.readingDate}.`;

  // Avoid duplicate alert for same reading update with same value
  const existing = await query(
    `SELECT id FROM alerts WHERE reading_id = $1 AND value_mgdl = $2 LIMIT 1`,
    [payload.readingId, payload.valueMgdl],
  );
  if (existing.rows.length > 0) return;

  await query(
    `INSERT INTO alerts (id, user_id, reading_id, severity, value_mgdl, message)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [crypto.randomUUID(), payload.userId, payload.readingId, severity, payload.valueMgdl, message],
  );
}
