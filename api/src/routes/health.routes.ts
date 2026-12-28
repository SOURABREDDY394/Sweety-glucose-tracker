import { Router } from 'express';
import { checkDbHealth } from '../config/db.js';
import { checkRedisHealth } from '../config/redis.js';
import { getQueueTelemetry } from '../queues/queues.js';
import { asyncHandler } from '../middleware/error.js';

export const healthRouter = Router();

healthRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [db, redis, queues] = await Promise.all([
      checkDbHealth(),
      checkRedisHealth(),
      getQueueTelemetry(),
    ]);
    const ok = db.ok;
    res.status(ok ? 200 : 503).json({
      service: 'sweety-api',
      status: ok ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      dependencies: {
        postgres: db,
        redis,
        bullmq: queues,
      },
    });
  }),
);
