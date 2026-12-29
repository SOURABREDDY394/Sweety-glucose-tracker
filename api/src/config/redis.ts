import { Redis } from 'ioredis';
import { env } from './env.js';

let redisClient: Redis | null = null;
let redisAvailable = false;

export const cacheStats = {
  hits: 0,
  misses: 0,
  invalidations: 0,
  tier: 'memory-lru' as 'redis' | 'memory-lru',
};

// Bounded in-process LRU fallback so warm API instances still serve repeat
// report queries in <2ms even when Redis is unavailable.
const MAX_MEM_KEYS = 250;
const memoryCache = new Map<string, { raw: string; expiresAt: number }>();

function memGet<T>(key: string): T | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh LRU order
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return JSON.parse(hit.raw) as T;
}

function memSet(key: string, value: unknown, ttlSeconds: number) {
  if (memoryCache.size >= MAX_MEM_KEYS) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, {
    raw: JSON.stringify(value),
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function memInvalidatePrefix(prefix: string): number {
  let removed = 0;
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
      removed += 1;
    }
  }
  return removed;
}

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
  if (env.NODE_ENV === 'test') return null;
  if (isRedisReady() && redisClient) {
    cacheStats.tier = 'redis';
    try {
      const raw = await redisClient.get(key);
      if (raw) {
        cacheStats.hits += 1;
        return JSON.parse(raw) as T;
      }
      cacheStats.misses += 1;
      return null;
    } catch {
      // fall through to memory LRU
    }
  }
  cacheStats.tier = 'memory-lru';
  const local = memGet<T>(key);
  if (local) {
    cacheStats.hits += 1;
    return local;
  }
  cacheStats.misses += 1;
  return null;
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds: number = env.REPORTS_CACHE_TTL_SECONDS,
): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  if (isRedisReady() && redisClient) {
    try {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return;
    } catch {
      // fall through
    }
  }
  memSet(key, value, Math.min(ttlSeconds, 120));
}

export async function invalidateUserReportCache(userId: string): Promise<number> {
  const prefix = `sweety:reports:${userId}:`;
  const memDeleted = memInvalidatePrefix(prefix);
  cacheStats.invalidations += memDeleted;
  if (!isRedisReady() || !redisClient) return memDeleted;
  try {
    const keys = await redisClient.keys(`${prefix}*`);
    if (keys.length === 0) return memDeleted;
    const deleted = await redisClient.del(...keys);
    cacheStats.invalidations += deleted;
    return deleted + memDeleted;
  } catch {
    return memDeleted;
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
