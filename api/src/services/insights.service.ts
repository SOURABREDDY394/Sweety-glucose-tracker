import { query } from '../config/db.js';
import { cacheGet, cacheSet } from '../config/redis.js';
import { SLOTS, SLOT_META, type Slot } from './readings.service.js';

export interface MealImpactItem {
  mealTag: string;
  slot: Slot;
  slotLabel: string;
  count: number;
  average: number;
  highest: number;
  lowest: number;
  deltaFromOverall: number;
  inRangePct: number;
  verdict: 'gentle' | 'moderate' | 'spike';
}

export interface ClinicalInsight {
  id: string;
  kind: 'positive' | 'warning' | 'info';
  title: string;
  body: string;
  metric?: string;
}

export interface AgpSlotPercentile {
  slot: Slot;
  label: string;
  shortLabel: string;
  count: number;
  p10: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p90: number | null;
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return Math.round((sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)) * 10) / 10;
}

export async function getMealImpactAnalysis(
  userId: string,
  thresholds: { low: number; high: number } = { low: 70, high: 180 },
) {
  const cacheKey = `sweety:reports:${userId}:meal-impact:${thresholds.low}:${thresholds.high}`;
  const cached = await cacheGet<{
    overallAverage: number | null;
    bestMeals: MealImpactItem[];
    spikeTriggers: MealImpactItem[];
    allMeals: MealImpactItem[];
    cached: boolean;
  }>(cacheKey);
  if (cached) return { ...cached, cached: true };

  const res = await query<{
    slot: Slot;
    value_mgdl: number;
    meal_tag: string | null;
  }>(
    `SELECT slot, value_mgdl, meal_tag
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date >= CURRENT_DATE - INTERVAL '90 days'`,
    [userId],
  );

  const allVals = res.rows.map((r) => Number(r.value_mgdl));
  const overallAverage =
    allVals.length > 0
      ? Math.round((allVals.reduce((a, b) => a + b, 0) / allVals.length) * 10) / 10
      : null;

  const grouped = new Map<string, { mealTag: string; slot: Slot; values: number[] }>();
  for (const r of res.rows) {
    const tag = r.meal_tag?.trim();
    if (!tag) continue;
    const key = `${r.slot}::${tag.toLowerCase()}`;
    if (!grouped.has(key)) {
      grouped.set(key, { mealTag: tag, slot: r.slot, values: [] });
    }
    grouped.get(key)!.values.push(Number(r.value_mgdl));
  }

  const allMeals: MealImpactItem[] = Array.from(grouped.values())
    .filter((g) => g.values.length >= 2)
    .map((g) => {
      const avg = Math.round((g.values.reduce((a, b) => a + b, 0) / g.values.length) * 10) / 10;
      const inRange = g.values.filter((v) => v >= thresholds.low && v <= thresholds.high).length;
      const inRangePct = Math.round((inRange / g.values.length) * 100);
      const deltaFromOverall =
        overallAverage !== null ? Math.round((avg - overallAverage) * 10) / 10 : 0;
      const verdict: MealImpactItem['verdict'] =
        avg > thresholds.high || deltaFromOverall >= 18
          ? 'spike'
          : avg <= (overallAverage ?? 130) - 5 && inRangePct >= 80
            ? 'gentle'
            : 'moderate';
      return {
        mealTag: g.mealTag,
        slot: g.slot,
        slotLabel: SLOT_META[g.slot].label,
        count: g.values.length,
        average: avg,
        highest: Math.max(...g.values),
        lowest: Math.min(...g.values),
        deltaFromOverall,
        inRangePct,
        verdict,
      };
    });

  const mealOnly = allMeals.filter((m) => m.slot !== 'fasting');
  const pool = mealOnly.length >= 2 ? mealOnly : allMeals;
  const sortedByAvg = [...pool].sort((a, b) => a.average - b.average);
  const bestMeals = sortedByAvg.slice(0, 4);
  const spikeTriggers = [...pool].sort((a, b) => b.average - a.average).slice(0, 4);

  const payload = {
    overallAverage,
    bestMeals,
    spikeTriggers,
    allMeals: sortedByAvg,
    cached: false,
  };
  await cacheSet(cacheKey, payload);
  return payload;
}

export async function getClinicalInsightsAndAgp(
  userId: string,
  thresholds: { low: number; high: number } = { low: 70, high: 180 },
) {
  const cacheKey = `sweety:reports:${userId}:insights-agp:${thresholds.low}:${thresholds.high}`;
  const cached = await cacheGet<{
    insights: ClinicalInsight[];
    agp: AgpSlotPercentile[];
    weekDelta: number | null;
    thisWeekAvg: number | null;
    lastWeekAvg: number | null;
    cached: boolean;
  }>(cacheKey);
  if (cached) return { ...cached, cached: true };

  const res = await query<{
    reading_date: string | Date;
    slot: Slot;
    value_mgdl: number;
  }>(
    `SELECT reading_date, slot, value_mgdl
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date >= CURRENT_DATE - INTERVAL '60 days'
     ORDER BY reading_date DESC`,
    [userId],
  );

  const rows = res.rows.map((r) => ({
    date: r.reading_date instanceof Date ? r.reading_date.toISOString().slice(0, 10) : String(r.reading_date).slice(0, 10),
    slot: r.slot,
    value: Number(r.value_mgdl),
  }));

  // AGP percentiles per slot
  const agp: AgpSlotPercentile[] = SLOTS.map((s) => {
    const vals = rows.filter((r) => r.slot === s).map((r) => r.value).sort((a, b) => a - b);
    return {
      slot: s,
      label: SLOT_META[s].label,
      shortLabel: SLOT_META[s].shortLabel,
      count: vals.length,
      p10: percentile(vals, 10),
      p25: percentile(vals, 25),
      p50: percentile(vals, 50),
      p75: percentile(vals, 75),
      p90: percentile(vals, 90),
    };
  });

  // Week-over-week velocity
  const now = new Date();
  const d7 = new Date(now);
  d7.setDate(now.getDate() - 7);
  const d14 = new Date(now);
  d14.setDate(now.getDate() - 14);
  const iso7 = d7.toISOString().slice(0, 10);
  const iso14 = d14.toISOString().slice(0, 10);

  const thisWeekVals = rows.filter((r) => r.date > iso7).map((r) => r.value);
  const lastWeekVals = rows.filter((r) => r.date <= iso7 && r.date > iso14).map((r) => r.value);

  const avg = (arr: number[]) =>
    arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;

  const thisWeekAvg = avg(thisWeekVals);
  const lastWeekAvg = avg(lastWeekVals);
  const weekDelta =
    thisWeekAvg !== null && lastWeekAvg !== null
      ? Math.round((thisWeekAvg - lastWeekAvg) * 10) / 10
      : null;

  const insights: ClinicalInsight[] = [];

  if (rows.length === 0) {
    insights.push({
      id: 'empty',
      kind: 'info',
      title: 'Start your baseline',
      body: 'Log at least 7 readings across your 4 daily slots to unlock automated glucose pattern insights.',
    });
  } else {
    // 1. Week-over-week trend
    if (weekDelta !== null) {
      if (weekDelta <= -3) {
        insights.push({
          id: 'wow-good',
          kind: 'positive',
          title: 'Trending steadier this week',
          body: `Your 7-day average (${thisWeekAvg} mg/dL) improved compared to last week (${lastWeekAvg} mg/dL).`,
          metric: `${weekDelta} mg/dL`,
        });
      } else if (weekDelta >= 6) {
        insights.push({
          id: 'wow-up',
          kind: 'warning',
          title: 'Weekly drift upward',
          body: `Your 7-day average rose to ${thisWeekAvg} mg/dL from ${lastWeekAvg} mg/dL last week. Review post-meal tags.`,
          metric: `+${weekDelta} mg/dL`,
        });
      }
    }

    // 2. Peak spike slot vs fasting baseline
    const fastingSlot = agp.find((a) => a.slot === 'fasting');
    const mealSlots = agp.filter((a) => a.slot !== 'fasting' && a.p50 !== null);
    if (fastingSlot?.p50 !== null && fastingSlot?.p50 !== undefined && mealSlots.length > 0) {
      const highestMeal = mealSlots.reduce((best, cur) =>
        (cur.p50 ?? 0) > (best.p50 ?? 0) ? cur : best,
      );
      const diff = Math.round(((highestMeal.p50 ?? 0) - fastingSlot.p50) * 10) / 10;
      if (diff >= 30) {
        insights.push({
          id: 'peak-slot',
          kind: diff >= 55 ? 'warning' : 'info',
          title: `${highestMeal.label} is your biggest swing`,
          body: `Median ${highestMeal.label.toLowerCase()} glucose sits at ${highestMeal.p50} mg/dL vs ${fastingSlot.p50} mg/dL fasting.`,
          metric: `+${diff} mg/dL`,
        });
      }
    }

    // 3. Dawn / Fasting check
    if (fastingSlot?.p50 !== null && fastingSlot?.p50 !== undefined) {
      if (fastingSlot.p50 > 125) {
        insights.push({
          id: 'fasting-high',
          kind: 'warning',
          title: 'Elevated fasting baseline',
          body: `Median fasting reading is ${fastingSlot.p50} mg/dL over the last 60 days — consider sharing this pattern with your doctor.`,
          metric: `${fastingSlot.p50} med`,
        });
      } else if (fastingSlot.p50 <= 105) {
        insights.push({
          id: 'fasting-great',
          kind: 'positive',
          title: 'Calm overnight fasting baseline',
          body: `Your median fasting glucose is ${fastingSlot.p50} mg/dL — a strong metabolic anchor.`,
          metric: `${fastingSlot.p50} med`,
        });
      }
    }

    // 4. Low alert frequency
    const lowCount = rows.filter((r) => r.value < thresholds.low).length;
    if (lowCount >= 2) {
      insights.push({
        id: 'lows',
        kind: 'warning',
        title: `${lowCount} low readings in 60 days`,
        body: `Multiple values dipped below ${thresholds.low} mg/dL. Keep fast-acting carbs handy and review evening meals.`,
        metric: `<${thresholds.low}`,
      });
    }

    // 5. Consistency praise
    const distinctDays = new Set(rows.filter((r) => r.date > iso7).map((r) => r.date)).size;
    if (distinctDays >= 6) {
      insights.push({
        id: 'consistency',
        kind: 'positive',
        title: 'Strong logging consistency',
        body: `You logged readings on ${distinctDays} of the last 7 days, keeping your reports clinically reliable.`,
        metric: `${distinctDays}/7 days`,
      });
    }
  }

  const payload = {
    insights: insights.slice(0, 4),
    agp,
    weekDelta,
    thisWeekAvg,
    lastWeekAvg,
    cached: false,
  };
  await cacheSet(cacheKey, payload);
  return payload;
}
