export type GlucoseUnit = 'mg/dL' | 'mmol/L';
export type Slot = 'fasting' | 'breakfast' | 'lunch' | 'dinner';

export const SLOT_LIST: Slot[] = ['fasting', 'breakfast', 'lunch', 'dinner'];

export const SLOT_INFO: Record<
  Slot,
  { label: string; short: string; window: string; num: string; color: string }
> = {
  fasting: {
    label: 'Fasting',
    short: 'FAST',
    window: '6:00 – 9:00 AM',
    num: '01',
    color: '#2a1830',
  },
  breakfast: {
    label: 'After Breakfast',
    short: 'BKFT',
    window: '2h post-meal',
    num: '02',
    color: '#ff7a2f',
  },
  lunch: {
    label: 'After Lunch',
    short: 'LNCH',
    window: '2h post-meal',
    num: '03',
    color: '#e12d4b',
  },
  dinner: {
    label: 'After Dinner',
    short: 'DINR',
    window: '2h post-meal',
    num: '04',
    color: '#15804d',
  },
};

export function mgdlToMmol(mgdl: number): number {
  return Math.round((mgdl / 18.0182) * 10) / 10;
}

export function formatGlucose(mgdl: number | null | undefined, unit: GlucoseUnit): string {
  if (mgdl === null || mgdl === undefined || Number.isNaN(mgdl)) return '—';
  if (unit === 'mmol/L') {
    return mgdlToMmol(mgdl).toFixed(1);
  }
  return Number.isInteger(mgdl) ? String(mgdl) : mgdl.toFixed(1);
}

export function getGlucoseStatus(
  valueMgdl: number,
  targetLow = 70,
  targetHigh = 180,
): { key: 'low' | 'in-range' | 'high' | 'critical'; label: string } {
  if (valueMgdl < 54) return { key: 'critical', label: 'Critical Low' };
  if (valueMgdl < targetLow) return { key: 'low', label: 'Low' };
  if (valueMgdl > 300) return { key: 'critical', label: 'Critical High' };
  if (valueMgdl > targetHigh) return { key: 'high', label: 'Elevated' };
  return { key: 'in-range', label: 'In Range' };
}

export function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatLongDate(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
