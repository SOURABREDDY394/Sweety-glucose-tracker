import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { QUEUE_NAMES } from './queues.js';
import { createAlertRecord, type Slot } from '../services/readings.service.js';
import { processExportJob } from '../services/exports.service.js';
import { getReportSummary } from '../services/reports.service.js';
import { closeDb } from '../config/db.js';

export function startWorkers() {
  const connection = { url: env.REDIS_URL };

  const alertsWorker = new Worker(
    QUEUE_NAMES.ALERTS,
    async (job) => {
      const payload = job.data as {
        userId: string;
        readingId: string;
        valueMgdl: number;
        slot: Slot;
        readingDate: string;
      };
      await createAlertRecord(payload);
      console.log(`[worker:alerts] Processed job ${job.id} (${payload.valueMgdl} mg/dL)`);
      return { processed: true };
    },
    { connection, concurrency: env.WORKER_CONCURRENCY },
  );

  const exportsWorker = new Worker(
    QUEUE_NAMES.EXPORTS,
    async (job) => {
      const { exportJobId } = job.data as { exportJobId: string };
      await processExportJob(exportJobId);
      console.log(`[worker:exports] Completed export job ${exportJobId}`);
      return { exportJobId };
    },
    { connection, concurrency: env.WORKER_CONCURRENCY },
  );

  const digestsWorker = new Worker(
    QUEUE_NAMES.DIGESTS,
    async (job) => {
      const { userId } = job.data as { userId: string };
      const summary = await getReportSummary(userId, 'daily');
      console.log(
        `[worker:digests] Prepared daily digest for ${userId}: count=${summary.stats.count}, avg=${summary.stats.average}`,
      );
      return {
        userId,
        count: summary.stats.count,
        average: summary.stats.average,
        generatedAt: new Date().toISOString(),
      };
    },
    { connection, concurrency: 2 },
  );

  for (const w of [alertsWorker, exportsWorker, digestsWorker]) {
    w.on('failed', (job, err) => {
      console.error(`[worker:${w.name}] Job ${job?.id} failed:`, err.message);
    });
  }

  console.log('[worker] Sweety BullMQ workers listening on alerts, exports, and digests queues');

  return async () => {
    await Promise.all([alertsWorker.close(), exportsWorker.close(), digestsWorker.close()]);
  };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('queues/worker.js') ||
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('queues/worker.ts');

if (isDirectRun) {
  const stop = startWorkers();
  const shutdown = async () => {
    console.log('[worker] Shutting down gracefully...');
    await stop();
    await closeDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
