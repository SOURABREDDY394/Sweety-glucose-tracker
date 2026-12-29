export type UserRole = 'patient' | 'doctor';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  inviteCode: string | null;
  unitPreference: 'mg/dL' | 'mmol/L';
  targetLow: number;
  targetHigh: number;
  specialty: string | null;
}

export interface DoctorSummary {
  id: string;
  fullName: string;
  email: string;
  specialty: string | null;
  linkedAt: string;
}

export interface Reading {
  id: string;
  userId: string;
  readingDate: string;
  slot: 'fasting' | 'breakfast' | 'lunch' | 'dinner';
  valueMgdl: number;
  notes: string | null;
  mealTag: string | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoreStats {
  count: number;
  highest: number | null;
  lowest: number | null;
  average: number | null;
  median: number | null;
  stdDev: number | null;
  cvPercent: number | null;
  estimatedA1c: number | null;
  timeInRange: {
    lowCount: number;
    inRangeCount: number;
    highCount: number;
    lowPct: number;
    inRangePct: number;
    highPct: number;
  };
}

export interface ReportSummary {
  period: 'daily' | 'mtd' | 'prev_month';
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
  slots: Array<{
    slot: 'fasting' | 'breakfast' | 'lunch' | 'dinner';
    label: string;
    shortLabel: string;
    count: number;
    average: number | null;
    highest: number | null;
    lowest: number | null;
  }>;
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

export interface AlertItem {
  id: string;
  readingId: string | null;
  patientId?: string;
  patientName?: string;
  severity: string;
  valueMgdl: number;
  message: string;
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  createdAt: string;
}

export interface CareNote {
  id: string;
  doctorId: string;
  doctorName: string;
  specialty: string | null;
  readingId: string | null;
  body: string;
  severity: 'info' | 'attention' | 'urgent';
  createdAt: string;
}

export interface ExportJob {
  id: string;
  bullJobId: string | null;
  format: 'csv' | 'json';
  period: 'daily' | 'mtd' | 'prev_month' | 'all';
  status: 'queued' | 'processing' | 'completed' | 'failed';
  filename: string;
  rowCount: number;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface HealthInfo {
  status: string;
  dependencies: {
    postgres: {
      ok: boolean;
      latencyMs: number;
      pool?: { total: number; idle: number; waiting: number };
    };
    redis: {
      ok: boolean;
      status: string;
      latencyMs: number;
      stats: {
        hits: number;
        misses: number;
        invalidations: number;
        tier?: 'redis' | 'memory-lru';
      };
    };
    bullmq: {
      backend: string;
      redisConnected: boolean;
      queues: Array<{
        name: string;
        waiting: number;
        active: number;
        completed: number;
        failed: number;
      }>;
    };
  };
}
