import { Redis } from 'ioredis';
import { env } from './env.js';

let redisClient: Redis | null = null;
let redisAvailable = false;

export const cacheStats = {
  hits: 0,
  misses: 0,
  invalidations: 0,
};

export function initRedis(): Redis | null {
  if (env.NODE_ENV === 'test') {
    return null;
  }
  if (process.env.VERCEL && !process.env.REDIS_URL) {
    return null;
  }
  if (redisClient) return redisClient;

  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // required by BullMQ
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy: (times) => {
      if (times > 10) return Math.min(times * 1000, 15_000);
      return Math.min(times * 200, 2000);
    },
  });

  client.on('ready', () => {
    redisAvailable = true;
    console.log('[redis] Connected and ready');
  });

  client.on('error', (err) => {
    if (redisAvailable) {
      console.warn('[redis] Connection lost:', err.message);
    }
    redisAvailable = false;
  });

  client.on('close', () => {
    redisAvailable = false;
  });

  redisClient = client;
  return client;
}

export function getRedis(): Redis | null {
  return redisClient;
}

export function isRedisReady(): boolean {
  return Boolean(redisClient && redisAvailable && redisClient.status === 'ready');
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isRedisReady() || !redisClient) {
    cacheStats.misses += 1;
    return null;
  }
  try {
    const raw = await redisClient.get(key);
    if (!raw) {
      cacheStats.misses += 1;
      return null;
    }
    cacheStats.hits += 1;
    return JSON.parse(raw) as T;
  } catch {
    cacheStats.misses += 1;
    return null;
  }
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds: number = env.REPORTS_CACHE_TTL_SECONDS,
): Promise<void> {
  if (!isRedisReady() || !redisClient) return;
  try {
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function invalidateUserReportCache(userId: string): Promise<number> {
  if (!isRedisReady() || !redisClient) return 0;
  try {
    const pattern = `sweety:reports:${userId}:*`;
    const keys = await redisClient.keys(pattern);
    if (keys.length === 0) return 0;
    const deleted = await redisClient.del(...keys);
    cacheStats.invalidations += deleted;
    return deleted;
  } catch {
    return 0;
  }
}

export async function checkRedisHealth(): Promise<{
  ok: boolean;
  status: string;
  latencyMs: number;
  stats: typeof cacheStats;
}> {
  const start = Date.now();
  if (!redisClient || !isRedisReady()) {
    return {
      ok: false,
      status: redisClient ? redisClient.status : 'disabled',
      latencyMs: Date.now() - start,
      stats: { ...cacheStats },
    };
  }
  try {
    await redisClient.ping();
    return {
      ok: true,
      status: 'ready',
      latencyMs: Date.now() - start,
      stats: { ...cacheStats },
    };
  } catch {
    return {
      ok: false,
      status: 'error',
      latencyMs: Date.now() - start,
      stats: { ...cacheStats },
    };
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit().catch(() => undefined);
    redisClient = null;
    redisAvailable = false;
  }
}
