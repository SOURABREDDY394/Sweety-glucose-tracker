import { query } from '../config/db.js';
import { cacheGet, cacheSet } from '../config/redis.js';
import { SLOTS, SLOT_META, todayIsoDate, type Slot } from './readings.service.js';

export type ReportPeriod = 'daily' | 'mtd' | 'prev_month';

export interface PeriodRange {
  period: ReportPeriod;
  label: string;
  from: string;
  to: string;
}

export interface CoreStats {
  count: number;
  highest: number | null;
  lowest: number | null;
  average: number | null;
  median: number | null;
  stdDev: number | null;
  cvPercent: number | null;
  estimatedA1c: number | null; // GMI formula: 3.31 + 0.02392 * mean_mgdl
  timeInRange: {
    lowCount: number;
    inRangeCount: number;
    highCount: number;
    lowPct: number;
    inRangePct: number;
    highPct: number;
  };
}

export interface SlotBreakdown {
  slot: Slot;
  label: string;
  shortLabel: string;
  count: number;
  average: number | null;
  highest: number | null;
  lowest: number | null;
}

export interface ReportSummary {
  period: ReportPeriod;
  label: string;
  from: string;
  to: string;
  targetLow: number;
  targetHigh: number;
  stats: CoreStats;
  comparison: {
    label: string;
    average: number | null;
    avgDelta: number | null;
    countDelta: number | null;
    tirDelta: number | null;
  };
  slots: SlotBreakdown[];
  dailySeries: Array<{
    date: string;
    average: number;
    highest: number;
    lowest: number;
    count: number;
    fasting: number | null;
    breakfast: number | null;
    lunch: number | null;
    dinner: number | null;
  }>;
  streakDays: number;
  cached: boolean;
  generatedAt: string;
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolvePeriodRange(period: ReportPeriod, anchorDate?: string): PeriodRange {
  const base = anchorDate ? new Date(`${anchorDate}T12:00:00`) : new Date();
  const year = base.getFullYear();
  const month = base.getMonth();

  if (period === 'daily') {
    const dStr = anchorDate ?? formatDate(base);
    return {
      period,
      label: `Daily · ${dStr}`,
      from: dStr,
      to: dStr,
    };
  }

  if (period === 'mtd') {
    const first = new Date(year, month, 1);
    const toDate = formatDate(base);
    const monthName = first.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    return {
      period,
      label: `MTD · ${monthName}`,
      from: formatDate(first),
      to: toDate,
    };
  }

  // prev_month
  const prevFirst = new Date(year, month - 1, 1);
  const prevLast = new Date(year, month, 0);
  const prevName = prevFirst.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  return {
    period,
    label: `Previous Month · ${prevName}`,
    from: formatDate(prevFirst),
    to: formatDate(prevLast),
  };
}

export function computeStats(
  values: number[],
  targetLow = 70,
  targetHigh = 180,
): CoreStats {
  const count = values.length;
  if (count === 0) {
    return {
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      median: null,
      stdDev: null,
      cvPercent: null,
      estimatedA1c: null,
      timeInRange: {
        lowCount: 0,
        inRangeCount: 0,
        highCount: 0,
        lowPct: 0,
        inRangePct: 0,
        highPct: 0,
      },
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const lowest = sorted[0];
  const highest = sorted[sorted.length - 1];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const average = Math.round((sum / count) * 10) / 10;

  const mid = Math.floor(count / 2);
  const median =
    count % 2 === 0
      ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
      : sorted[mid];

  const variance =
    count > 1
      ? sorted.reduce((acc, v) => acc + (v - average) ** 2, 0) / count
      : 0;
  const stdDev = Math.round(Math.sqrt(variance) * 10) / 10;
  const cvPercent = average > 0 ? Math.round((stdDev / average) * 1000) / 10 : 0;

  // Glucose Management Indicator (GMI / eA1C)
  const estimatedA1c = Math.round((3.31 + 0.02392 * average) * 10) / 10;

  let lowCount = 0;
  let inRangeCount = 0;
  let highCount = 0;
  for (const v of sorted) {
    if (v < targetLow) lowCount += 1;
    else if (v > targetHigh) highCount += 1;
    else inRangeCount += 1;
  }

  return {
    count,
    highest,
    lowest,
    average,
    median,
    stdDev,
    cvPercent,
    estimatedA1c,
    timeInRange: {
      lowCount,
      inRangeCount,
      highCount,
      lowPct: Math.round((lowCount / count) * 1000) / 10,
      inRangePct: Math.round((inRangeCount / count) * 1000) / 10,
      highPct: Math.round((highCount / count) * 1000) / 10,
    },
  };
}

function normalizeDate(v: string | Date): string {
  if (typeof v === 'string') return v.slice(0, 10);
  return formatDate(v);
}

export async function getStreakDays(userId: string): Promise<number> {
  const res = await query<{ reading_date: string | Date }>(
    `SELECT DISTINCT reading_date
     FROM glucose_readings
     WHERE user_id = $1
     ORDER BY reading_date DESC
     LIMIT 120`,
    [userId],
  );
  if (res.rows.length === 0) return 0;

  const dates = new Set(res.rows.map((r) => normalizeDate(r.reading_date)));
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  // If today has no reading yet, allow streak starting yesterday
  if (!dates.has(formatDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (dates.has(formatDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function getReportSummary(
  userId: string,
  period: ReportPeriod,
  anchorDate?: string,
  thresholds: { low: number; high: number } = { low: 70, high: 180 },
): Promise<ReportSummary> {
  const effectiveAnchor = anchorDate ?? todayIsoDate();
  const cacheKey = `sweety:reports:${userId}:summary:${period}:${effectiveAnchor}:${thresholds.low}:${thresholds.high}`;
  const cached = await cacheGet<ReportSummary>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const range = resolvePeriodRange(period, effectiveAnchor);
  const res = await query<{
    reading_date: string | Date;
    slot: Slot;
    value_mgdl: number;
  }>(
    `SELECT reading_date, slot, value_mgdl
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date ASC`,
    [userId, range.from, range.to],
  );

  const values = res.rows.map((r) => Number(r.value_mgdl));
  const stats = computeStats(values, thresholds.low, thresholds.high);

  // Slot breakdown
  const slotMap = new Map<Slot, number[]>();
  for (const s of SLOTS) slotMap.set(s, []);
  for (const r of res.rows) {
    slotMap.get(r.slot)?.push(Number(r.value_mgdl));
  }

  const slots: SlotBreakdown[] = SLOTS.map((s) => {
    const vals = slotMap.get(s) ?? [];
    const st = computeStats(vals, thresholds.low, thresholds.high);
    return {
      slot: s,
      label: SLOT_META[s].label,
      shortLabel: SLOT_META[s].shortLabel,
      count: st.count,
      average: st.average,
      highest: st.highest,
      lowest: st.lowest,
    };
  });

  // Daily series
  const dayMap = new Map<
    string,
    { values: number[]; fasting: number | null; breakfast: number | null; lunch: number | null; dinner: number | null }
  >();
  for (const r of res.rows) {
    const d = normalizeDate(r.reading_date);
    if (!dayMap.has(d)) {
      dayMap.set(d, { values: [], fasting: null, breakfast: null, lunch: null, dinner: null });
    }
    const entry = dayMap.get(d)!;
    const val = Number(r.value_mgdl);
    entry.values.push(val);
    entry[r.slot] = val;
  }

  const dailySeries = Array.from(dayMap.entries()).map(([date, entry]) => {
    const sum = entry.values.reduce((a, b) => a + b, 0);
    return {
      date,
      average: Math.round((sum / entry.values.length) * 10) / 10,
      highest: Math.max(...entry.values),
      lowest: Math.min(...entry.values),
      count: entry.values.length,
      fasting: entry.fasting,
      breakfast: entry.breakfast,
      lunch: entry.lunch,
      dinner: entry.dinner,
    };
  });

  // Comparison period
  let compLabel = 'Previous Day';
  let compFrom = range.from;
  let compTo = range.to;
  if (period === 'daily') {
    const prev = new Date(`${range.from}T12:00:00`);
    prev.setDate(prev.getDate() - 1);
    compFrom = formatDate(prev);
    compTo = compFrom;
    compLabel = `vs ${compFrom}`;
  } else if (period === 'mtd') {
    const prevRange = resolvePeriodRange('prev_month', effectiveAnchor);
    compFrom = prevRange.from;
    compTo = prevRange.to;
    compLabel = 'vs Previous Month';
  } else {
    const base = new Date(`${range.from}T12:00:00`);
    const pFirst = new Date(base.getFullYear(), base.getMonth() - 1, 1);
    const pLast = new Date(base.getFullYear(), base.getMonth(), 0);
    compFrom = formatDate(pFirst);
    compTo = formatDate(pLast);
    compLabel = `vs ${pFirst.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;
  }

  const compRes = await query<{ value_mgdl: number }>(
    `SELECT value_mgdl FROM glucose_readings WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [userId, compFrom, compTo],
  );
  const compStats = computeStats(
    compRes.rows.map((r) => Number(r.value_mgdl)),
    thresholds.low,
    thresholds.high,
  );

  const streakDays = await getStreakDays(userId);

  const summary: ReportSummary = {
    period,
    label: range.label,
    from: range.from,
    to: range.to,
    targetLow: thresholds.low,
    targetHigh: thresholds.high,
    stats,
    comparison: {
      label: compLabel,
      average: compStats.average,
      avgDelta:
        stats.average !== null && compStats.average !== null
          ? Math.round((stats.average - compStats.average) * 10) / 10
          : null,
      countDelta: stats.count - compStats.count,
      tirDelta:
        stats.count > 0 && compStats.count > 0
          ? Math.round((stats.timeInRange.inRangePct - compStats.timeInRange.inRangePct) * 10) / 10
          : null,
    },
    slots,
    dailySeries,
    streakDays,
    cached: false,
    generatedAt: new Date().toISOString(),
  };

  await cacheSet(cacheKey, summary);
  return summary;
}

export async function getAllPeriodsOverview(
  userId: string,
  anchorDate?: string,
  thresholds: { low: number; high: number } = { low: 70, high: 180 },
) {
  const [daily, mtd, prevMonth] = await Promise.all([
    getReportSummary(userId, 'daily', anchorDate, thresholds),
    getReportSummary(userId, 'mtd', anchorDate, thresholds),
    getReportSummary(userId, 'prev_month', anchorDate, thresholds),
  ]);
  return { daily, mtd, prevMonth };
}

export async function getHeatmapData(userId: string, days = 60) {
  const cacheKey = `sweety:reports:${userId}:heatmap:${days}`;
  const cached = await cacheGet<{
    items: Array<{ date: string; count: number; average: number | null }>;
    cached: boolean;
  }>(cacheKey);
  if (cached) return { ...cached, cached: true };

  const end = new Date();
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setDate(end.getDate() - (days - 1));

  const res = await query<{ reading_date: string | Date; count: string; avg: string }>(
    `SELECT reading_date, COUNT(*)::text AS count, ROUND(AVG(value_mgdl)::numeric, 1)::text AS avg
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     GROUP BY reading_date
     ORDER BY reading_date ASC`,
    [userId, formatDate(start), formatDate(end)],
  );

  const byDate = new Map<string, { count: number; average: number }>();
  for (const r of res.rows) {
    byDate.set(normalizeDate(r.reading_date), {
      count: Number(r.count),
      average: Number(r.avg),
    });
  }

  const items: Array<{ date: string; count: number; average: number | null }> = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const ds = formatDate(d);
    const hit = byDate.get(ds);
    items.push({
      date: ds,
      count: hit?.count ?? 0,
      average: hit?.average ?? null,
    });
  }

  const payload = { items, cached: false };
  await cacheSet(cacheKey, payload);
  return payload;
}
