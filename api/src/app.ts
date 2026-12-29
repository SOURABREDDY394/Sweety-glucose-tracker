import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { corsOrigins, env } from './config/env.js';
import { query, runMigrations } from './config/db.js';
import { initRedis } from './config/redis.js';
import { seedDatabase } from './db/seed.js';
import { errorHandler } from './middleware/error.js';
import { rateLimit } from './middleware/rateLimit.js';
import { healthRouter } from './routes/health.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { readingsRouter } from './routes/readings.routes.js';
import { reportsRouter } from './routes/reports.routes.js';
import { jobsRouter } from './routes/jobs.routes.js';
import { alertsRouter } from './routes/alerts.routes.js';
import { doctorRouter } from './routes/doctor.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (corsOrigins.includes(origin) || env.NODE_ENV === 'development') {
          return cb(null, true);
        }
        try {
          const host = new URL(origin).hostname;
          if (
            host === process.env.VERCEL_URL ||
            host === process.env.VERCEL_PROJECT_PRODUCTION_URL ||
            host.endsWith('.vercel.app')
          ) {
            return cb(null, true);
          }
        } catch {
          // fall through
        }
        return cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.use((req, res, next) => {
    const reqId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
    const start = Date.now();
    res.setHeader('X-Request-Id', reqId);
    const originalWriteHead = res.writeHead.bind(res);
    res.writeHead = function (...args: Parameters<typeof res.writeHead>) {
      if (!res.headersSent) {
        res.setHeader('X-Response-Time', `${Date.now() - start}ms`);
      }
      return originalWriteHead(...args);
    } as typeof res.writeHead;
    next();
  });

  app.use('/api', rateLimit());

  if (process.env.VERCEL) {
    initRedis();
    let dbInit: Promise<void> | null = null;
    app.use('/api', (req, _res, next) => {
      if (req.path === '/health' || !process.env.DATABASE_URL) {
        return next();
      }
      if (!dbInit) {
        dbInit = (async () => {
          try {
            // Fast check avoids running full DDL on every warm/cold lambda boot
            let needsMigrate = false;
            try {
              await query('SELECT 1 FROM users LIMIT 1');
            } catch (err) {
              if ((err as { code?: string })?.code === '42P01') {
                needsMigrate = true;
              } else {
                throw err;
              }
            }
            if (needsMigrate) {
              await runMigrations();
            }
            if (process.env.AUTO_SEED_DEMO === 'true') {
              const existing = await query<{ count: string }>(
                `SELECT COUNT(*)::text AS count FROM users WHERE email = 'sourab@sweety.health'`,
              );
              if (Number(existing.rows[0]?.count ?? 0) === 0) {
                await seedDatabase();
              }
            }
          } catch (err) {
            console.error('[vercel:db-init]', err instanceof Error ? err.message : err);
            dbInit = null;
          }
        })();
      }
      dbInit.then(() => next()).catch(next);
    });
  }

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/readings', readingsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/jobs', jobsRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/doctor', doctorRouter);

  app.get('/', (_req, res) => {
    res.json({
      name: 'Sweety Glucose Tracker API',
      status: 'running',
      docs: '/api/health',
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}

const defaultApp = createApp();
export default defaultApp;
