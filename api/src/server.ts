import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDb, runMigrations } from './config/db.js';
import { initRedis, closeRedis } from './config/redis.js';
import { closeQueues } from './queues/queues.js';
import { startWorkers } from './queues/worker.js';

async function bootstrap() {
  const app = createApp();

  // Initialize Redis (non-fatal if unavailable locally)
  initRedis();

  // Try running idempotent migrations on startup
  try {
    await runMigrations();
    console.log('[db] Schema verified');
  } catch (err) {
    console.warn(
      '[db] Could not connect/migrate on startup. Ensure PostgreSQL is running:',
      err instanceof Error ? err.message : err,
    );
  }

  let stopWorkers: (() => Promise<void>) | undefined;
  if (env.ENABLE_EMBEDDED_WORKER) {
    stopWorkers = startWorkers();
  }

  const server = app.listen(env.PORT, () => {
    console.log(`[sweety-api] Listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    console.log('[sweety-api] Shutting down...');
    server.close();
    if (stopWorkers) await stopWorkers();
    await closeQueues();
    await closeRedis();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[sweety-api] Fatal startup error:', err);
  process.exit(1);
});
