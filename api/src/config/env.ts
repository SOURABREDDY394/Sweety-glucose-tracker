import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .default('postgresql://sweety:sweety_dev_pass@localhost:5432/sweety'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  REPORTS_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('sweety-dev-secret-change-this-in-production-64-chars'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('sweety-dev-refresh-secret-change-this-in-production-64-chars'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(180),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(30),
  ALERT_LOW_THRESHOLD: z.coerce.number().int().min(40).max(100).default(70),
  ALERT_HIGH_THRESHOLD: z.coerce.number().int().min(180).max(500).default(250),
  ENABLE_EMBEDDED_WORKER: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(4),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
