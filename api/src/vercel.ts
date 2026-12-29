import { createApp } from './app.js';
import { initRedis } from './config/redis.js';
import { runMigrations } from './config/db.js';
import { seedDatabase } from './db/seed.js';

initRedis();

let initPromise: Promise<void> | null = null;

function ensureDbReady(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return Promise.resolve();
  }
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await runMigrations();
        if (process.env.AUTO_SEED_DEMO === 'true') {
          await seedDatabase();
        }
      } catch (err) {
        console.error('[vercel:db-init]', err instanceof Error ? err.message : err);
        initPromise = null;
      }
    })();
  }
  return initPromise;
}

const app = createApp();

export default async function handler(
  req: import('express').Request,
  res: import('express').Response,
) {
  await ensureDbReady();
  return app(req, res);
}
