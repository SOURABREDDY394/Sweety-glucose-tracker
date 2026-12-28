import { describe, expect, it } from 'vitest';
import { computeStats, resolvePeriodRange } from '../src/services/reports.service.js';

describe('Clinical glucose report math', () => {
  it('returns null aggregates and zero count for empty readings', () => {
    const stats = computeStats([]);
    expect(stats.count).toBe(0);
    expect(stats.highest).toBeNull();
    expect(stats.lowest).toBeNull();
    expect(stats.average).toBeNull();
    expect(stats.estimatedA1c).toBeNull();
    expect(stats.timeInRange.inRangePct).toBe(0);
  });

  it('computes highest, lowest, average, count, median, SD, CV, GMI, and TIR accurately', () => {
    const values = [62, 95, 120, 140, 210];
    const stats = computeStats(values, 70, 180);

    expect(stats.count).toBe(5);
    expect(stats.lowest).toBe(62);
    expect(stats.highest).toBe(210);
    expect(stats.average).toBe(125.4);
    expect(stats.median).toBe(120);
    expect(stats.estimatedA1c).toBe(6.3);
    expect(stats.timeInRange.lowCount).toBe(1);
    expect(stats.timeInRange.inRangeCount).toBe(3);
    expect(stats.timeInRange.highCount).toBe(1);
    expect(stats.timeInRange.lowPct).toBe(20);
    expect(stats.timeInRange.inRangePct).toBe(60);
    expect(stats.timeInRange.highPct).toBe(20);
    expect(stats.stdDev).toBeGreaterThan(0);
    expect(stats.cvPercent).toBeGreaterThan(0);
  });

  it('resolves Daily, MTD, and Previous Month ranges accurately across year boundaries', () => {
    const daily = resolvePeriodRange('daily', '2026-12-29');
    expect(daily.from).toBe('2026-12-29');
    expect(daily.to).toBe('2026-12-29');

    const mtd = resolvePeriodRange('mtd', '2026-12-29');
    expect(mtd.from).toBe('2026-12-01');
    expect(mtd.to).toBe('2026-12-29');

    const prev = resolvePeriodRange('prev_month', '2026-12-29');
    expect(prev.from).toBe('2026-11-01');
    expect(prev.to).toBe('2026-11-30');

    const janPrev = resolvePeriodRange('prev_month', '2027-01-10');
    expect(janPrev.from).toBe('2026-12-01');
    expect(janPrev.to).toBe('2026-12-31');
  });
});
