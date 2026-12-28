import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { corsOrigins, env } from './config/env.js';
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

  app.use('/api', rateLimit());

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
