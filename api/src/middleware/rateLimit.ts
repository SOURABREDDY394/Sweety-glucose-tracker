import type { Request, Response, NextFunction } from 'express';
import { getRedis, isRedisReady } from '../config/redis.js';
import { env } from '../config/env.js';

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Redis-backed sliding/fixed window rate limiter with safe in-memory fallback
 * when Redis is unavailable (e.g. local dev without Docker or unit tests).
 */
export function rateLimit(opts?: { max?: number; windowSeconds?: number; prefix?: string }) {
  const max = opts?.max ?? env.RATE_LIMIT_MAX_REQUESTS;
  const windowSeconds = opts?.windowSeconds ?? env.RATE_LIMIT_WINDOW_SECONDS;
  const prefix = opts?.prefix ?? 'api';

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (env.NODE_ENV === 'test') {
      next();
      return;
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `sweety:rl:${prefix}:${ip}`;

    if (isRedisReady()) {
      const redis = getRedis();
      if (redis) {
        try {
          const current = await redis.incr(key);
          if (current === 1) {
            await redis.expire(key, windowSeconds);
          }
          const ttl = await redis.ttl(key);
          res.setHeader('X-RateLimit-Limit', String(max));
          res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - current)));
          res.setHeader('X-RateLimit-Reset', String(Math.max(0, ttl)));
          res.setHeader('X-RateLimit-Backend', 'redis');

          if (current > max) {
            res.status(429).json({
              error: 'Too many requests. Please slow down and try again shortly.',
              code: 'RATE_LIMITED',
              retryAfterSeconds: ttl,
            });
            return;
          }
          next();
          return;
        } catch {
          // Fall through to memory limiter
        }
      }
    }

    const now = Date.now();
    const existing = memoryBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      memoryBuckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(max - 1));
      res.setHeader('X-RateLimit-Backend', 'memory');
      next();
      return;
    }

    existing.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - existing.count)));
    res.setHeader('X-RateLimit-Backend', 'memory');

    if (existing.count > max) {
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };
}
