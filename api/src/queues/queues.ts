import { Queue } from 'bullmq';
import { getRedis, isRedisReady } from '../config/redis.js';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { createAlertRecord, type Slot } from '../services/readings.service.js';
import { processExportJob } from '../services/exports.service.js';

export const QUEUE_NAMES = {
  ALERTS: 'sweety-alerts',
  EXPORTS: 'sweety-exports',
  DIGESTS: 'sweety-digests',
} as const;

let alertsQueue: Queue | null = null;
let exportsQueue: Queue | null = null;
let digestsQueue: Queue | null = null;

export function getQueues() {
  if (env.NODE_ENV === 'test' || !isRedisReady()) {
    return null;
  }
  const connection = getRedis();
  if (!connection) return null;

  if (!alertsQueue) {
    alertsQueue = new Queue(QUEUE_NAMES.ALERTS, {
      connection: { url: env.REDIS_URL },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  if (!exportsQueue) {
    exportsQueue = new Queue(QUEUE_NAMES.EXPORTS, {
      connection: { url: env.REDIS_URL },
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'fixed', delay: 1500 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }
  if (!digestsQueue) {
    digestsQueue = new Queue(QUEUE_NAMES.DIGESTS, {
      connection: { url: env.REDIS_URL },
      defaultJobOptions: {
        attempts: 2,
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    });
  }
  return { alertsQueue, exportsQueue, digestsQueue };
}

export async function enqueueGlucoseAlert(payload: {
  userId: string;
  readingId: string;
  valueMgdl: number;
  slot: Slot;
  readingDate: string;
}): Promise<{ mode: 'bullmq' | 'inline'; jobId?: string }> {
  const queues = getQueues();
  if (queues) {
    try {
      const job = await queues.alertsQueue.add('evaluate-reading', payload);
      return { mode: 'bullmq', jobId: job.id };
    } catch {
      // Fallback below
    }
  }
  await createAlertRecord(payload);
  return { mode: 'inline' };
}

export async function enqueueExportJob(exportJobId: string): Promise<{ mode: 'bullmq' | 'inline'; jobId?: string }> {
  const queues = getQueues();
  if (queues) {
    try {
      const job = await queues.exportsQueue.add('generate-export', { exportJobId });
      await query(`UPDATE export_jobs SET bull_job_id = $1 WHERE id = $2`, [job.id ?? null, exportJobId]);
      return { mode: 'bullmq', jobId: job.id };
    } catch {
      // Fallback below
    }
  }
  // Safe async inline execution when Redis/worker isn't running
  setImmediate(() => {
    void processExportJob(exportJobId);
  });
  return { mode: 'inline' };
}

export async function enqueueDailyDigest(userId: string): Promise<{ mode: 'bullmq' | 'inline'; jobId?: string }> {
  const queues = getQueues();
  if (queues) {
    try {
      const job = await queues.digestsQueue.add('daily-digest', { userId, requestedAt: new Date().toISOString() });
      return { mode: 'bullmq', jobId: job.id };
    } catch {
      // Fallback
    }
  }
  return { mode: 'inline' };
}

export async function getQueueTelemetry() {
  const queues = getQueues();
  if (!queues) {
    return {
      backend: 'inline-fallback',
      redisConnected: false,
      queues: Object.values(QUEUE_NAMES).map((name) => ({
        name,
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
      })),
    };
  }

  try {
    const stats = await Promise.all(
      [
        [QUEUE_NAMES.ALERTS, queues.alertsQueue],
        [QUEUE_NAMES.EXPORTS, queues.exportsQueue],
        [QUEUE_NAMES.DIGESTS, queues.digestsQueue],
      ].map(async ([name, q]) => {
        const counts = await (q as Queue).getJobCounts('waiting', 'active', 'completed', 'failed');
        return {
          name,
          waiting: counts.waiting ?? 0,
          active: counts.active ?? 0,
          completed: counts.completed ?? 0,
          failed: counts.failed ?? 0,
        };
      }),
    );
    return {
      backend: 'bullmq',
      redisConnected: true,
      queues: stats,
    };
  } catch {
    return {
      backend: 'inline-fallback',
      redisConnected: false,
      queues: Object.values(QUEUE_NAMES).map((name) => ({
        name,
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
      })),
    };
  }
}

export async function closeQueues() {
  await Promise.all([
    alertsQueue?.close().catch(() => undefined),
    exportsQueue?.close().catch(() => undefined),
    digestsQueue?.close().catch(() => undefined),
  ]);
  alertsQueue = null;
  exportsQueue = null;
  digestsQueue = null;
}
