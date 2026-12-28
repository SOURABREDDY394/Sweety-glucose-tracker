import { describe, expect, it } from 'vitest';
import {
  createReadingSchema,
  glucoseValueSchema,
  isFutureDate,
  isValidCalendarDate,
  todayIsoDate,
} from '../src/services/readings.service.js';

describe('Glucose reading validation rules', () => {
  const today = todayIsoDate();

  it('accepts valid glucose values at exact boundaries (40 and 600)', () => {
    expect(glucoseValueSchema.safeParse(40).success).toBe(true);
    expect(glucoseValueSchema.safeParse(600).success).toBe(true);
    expect(glucoseValueSchema.safeParse(112).success).toBe(true);
  });

  it('rejects glucose values outside 40–600 mg/dL', () => {
    expect(glucoseValueSchema.safeParse(39).success).toBe(false);
    expect(glucoseValueSchema.safeParse(0).success).toBe(false);
    expect(glucoseValueSchema.safeParse(-10).success).toBe(false);
    expect(glucoseValueSchema.safeParse(601).success).toBe(false);
    expect(glucoseValueSchema.safeParse(999).success).toBe(false);
  });

  it('rejects non-integer glucose values', () => {
    expect(glucoseValueSchema.safeParse(120.5).success).toBe(false);
    expect(glucoseValueSchema.safeParse('abc').success).toBe(false);
  });

  it('accepts all four valid slots and rejects unknown slots', () => {
    for (const slot of ['fasting', 'breakfast', 'lunch', 'dinner']) {
      const res = createReadingSchema.safeParse({
        readingDate: today,
        slot,
        valueMgdl: 118,
      });
      expect(res.success).toBe(true);
    }
    const invalid = createReadingSchema.safeParse({
      readingDate: today,
      slot: 'midnight_snack',
      valueMgdl: 118,
    });
    expect(invalid.success).toBe(false);
  });

  it('rejects future dates and accepts today or past dates', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 2);
    const futureStr = tomorrow.toISOString().slice(0, 10);

    expect(isFutureDate(futureStr)).toBe(true);
    expect(isFutureDate(today)).toBe(false);
    expect(isFutureDate('2025-01-15')).toBe(false);

    const res = createReadingSchema.safeParse({
      readingDate: futureStr,
      slot: 'fasting',
      valueMgdl: 105,
    });
    expect(res.success).toBe(false);
  });

  it('rejects future recordedAt timestamps', () => {
    const futureTs = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const res = createReadingSchema.safeParse({
      readingDate: today,
      slot: 'fasting',
      valueMgdl: 105,
      recordedAt: futureTs,
    });
    expect(res.success).toBe(false);
  });

  it('rejects invalid calendar dates like 2026-02-30', () => {
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
    expect(isValidCalendarDate('2026-02-28')).toBe(true);
  });
});
