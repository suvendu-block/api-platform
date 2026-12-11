import type { Request, Response, NextFunction } from "express";
import { redis, redisConnected } from "../../../../packages/redis/src/connection.ts";
import { logger } from "../../../../packages/logger/src/logger.ts";


interface CacheOptions {
  ttl?: number;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  skipCacheFor?: (req: Request) => boolean;
}


interface CachedResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}


/**
 * Response cache middleware with TTL, key generation, and invalidation support.
 * Caches GET/HEAD responses in Redis.
 */
class ResponseCache {
  constructor(private defaultTtl: number = 300) {}

  async get(key: string): Promise<CachedResponse | null> {
    if (!redisConnected) return null;
    try {
      const data = await redis.get(`cache:${key}`);
      if (!data) return null;
      return JSON.parse(data) as CachedResponse;
    } catch (err) {
      logger.error(`Cache get error: ${(err as Error).message}`);
      return null;
    }
  }

  async set(key: string, response: CachedResponse, ttl: number): Promise<void> {
    if (!redisConnected) return;
    try {
      await redis.set(`cache:${key}`, JSON.stringify(response), "EX", ttl);
    } catch (err) {
      logger.error(`Cache set error: ${(err as Error).message}`);
    }
  }

  async del(key: string): Promise<void> {
    if (!redisConnected) return;
    try {
      await redis.del(`cache:${key}`);
    } catch (err) {
      logger.error(`Cache delete error: ${(err as Error).message}`);
    }
  }

  async clearPattern(pattern: string): Promise<void> {
    if (!redisConnected) return;
    try {
      const keys = await redis.keys(`cache:${pattern}`);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (err) {
      logger.error(`Cache clear pattern error: ${(err as Error).message}`);
    }
  }

  async clearAll(): Promise<void> {
    if (!redisConnected) return;
    try {
      const keys = await redis.keys("cache:*");
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (err) {
      logger.error(`Cache clear all error: ${(err as Error).message}`);
    }
  }
}


const cache = new ResponseCache();


export { cache, ResponseCache };


/**
 * Express middleware: response caching for GET/HEAD requests.
 */
export function responseCache(options: CacheOptions = {}) {
  const ttl = options.ttl ?? 300;
  const keyGenerator = options.keyGenerator ?? ((req) => `${req.method}:${req.originalUrl}`);

  return async (req: Request, res: Response, next: NextFunction) => {
    // Skip caching in test environment
    if (process.env.NODE_ENV === "test") {
      return next();
    }

    if (options.skip?.(req)) {
      return next();
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return next();
    }

    if (options.skipCacheFor?.(req)) {
      return next();
    }

    const key = keyGenerator(req);

    try {
      const cached = await cache.get(key);
      if (cached) {
        res.setHeader("X-Cache", "HIT");
        for (const [k, v] of Object.entries(cached.headers)) {
          res.setHeader(k, v);
        }
        return res.status(cached.statusCode).send(cached.body);
      }

      // Intercept res.send to cache the response
      const originalSend = res.send.bind(res);
      res.send = (body: any) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const responseData: CachedResponse = {
            statusCode: res.statusCode,
            headers: Object.fromEntries(
              Object.entries(res.getHeaders() as Record<string, string>)
            ),
            body: typeof body === "string" ? body : JSON.stringify(body),
          };
          cache.set(key, responseData, ttl).catch(() => {});
        }
        res.setHeader("X-Cache", "MISS");
        return originalSend(body);
      };

      next();
    } catch (err) {
      logger.error(`Response cache middleware error: ${(err as Error).message}`);
      next();
    }
  };
}


/**
 * Cache invalidation helpers
 */
export function invalidateCacheForPath(pathPattern: string) {
  return async () => {
    await cache.clearPattern(`*:${pathPattern}*`);
  };
}

export function invalidateCacheForMethodAndPath(method: string, pathPattern: string) {
  return async () => {
    await cache.clearPattern(`${method}:${pathPattern}*`);
  };
}

export function clearAllCache() {
  return async () => {
    await cache.clearAll();
  };
}
