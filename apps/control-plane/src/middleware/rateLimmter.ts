import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../packages/shared/src/constants/httpStatus.ts";
import { redis, redisConnected } from "../../../../packages/redis/src/connection.ts";
import { logger } from "../../../../packages/logger/src/logger.ts";


interface RateLimitOptions {
  windowMs: number;
  limit: number;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  message?: string;
  statusCode?: number;
  burst?: number;
}


interface TokenBucket {
  tokens: number;
  lastRefill: number;
}


interface FixedWindow {
  count: number;
  resetTime: number;
}


interface SlidingWindow {
  timestamps: number[];
}


/**
 * Fixed-window rate limiter (in-memory + Redis backup).
 * Counts requests in fixed time windows.
 */
class FixedWindowRateLimiter {
  private windows = new Map<string, FixedWindow>();

  constructor(
    private windowMs: number,
    private limit: number,
    private keyGenerator: (req: Request) => string = keyGenerators.ip
  ) {}

  async check(req: Request): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    if (!redisConnected) {
      return { allowed: true, remaining: this.limit, resetTime: Date.now() + this.windowMs };
    }
    const key = this.keyGenerator(req);
    const now = Date.now();
    const windowKey = `${key}:fixed:${Math.floor(now / this.windowMs)}`;

    try {
      const current = await redis.incr(windowKey);
      if (current === 1) {
        await redis.expire(windowKey, Math.ceil(this.windowMs / 1000));
      }
      const remaining = Math.max(0, this.limit - current);
      const resetTime = Math.floor(now / this.windowMs) * this.windowMs + this.windowMs;

      return {
        allowed: current <= this.limit,
        remaining,
        resetTime,
      };
    } catch (err) {
      logger.error(`Redis rate limit error: ${(err as Error).message}`);
      // Fallback to in-memory
      let window = this.windows.get(windowKey);
      if (!window || now > window.resetTime) {
        window = { count: 0, resetTime: now + this.windowMs };
        this.windows.set(windowKey, window);
      }
      window.count++;
      const remaining = Math.max(0, this.limit - window.count);

      return {
        allowed: window.count <= this.limit,
        remaining,
        resetTime: window.resetTime,
      };
    }
  }
}


/**
 * Token bucket rate limiter (Redis-backed).
 * Tokens refill at a steady rate; burst allowed up to bucket capacity.
 */
class TokenBucketRateLimiter {
  constructor(
    private windowMs: number,
    private limit: number,
    private keyGenerator: (req: Request) => string = keyGenerators.ip,
    private burst: number
  ) {}

  async check(req: Request): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    if (!redisConnected) {
      return { allowed: true, remaining: this.limit, resetTime: Date.now() + this.windowMs };
    }
    const key = this.keyGenerator(req);
    const bucketKey = `${key}:tokenbucket`;
    const now = Date.now();
    const capacity = this.limit + this.burst;
    const refillRate = this.limit / (this.windowMs / 1000); // tokens per second

    try {
      const bucketData = await redis.get(bucketKey);
      let bucket: TokenBucket;

      if (bucketData) {
        bucket = JSON.parse(bucketData);
        // Refill tokens based on elapsed time
        const elapsed = (now - bucket.lastRefill) / 1000;
        bucket.tokens = Math.min(capacity, bucket.tokens + elapsed * refillRate);
        bucket.lastRefill = now;
      } else {
        bucket = { tokens: capacity, lastRefill: now };
      }

      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        await redis.set(bucketKey, JSON.stringify(bucket), "EX", Math.ceil(this.windowMs / 1000));
        return {
          allowed: true,
          remaining: Math.floor(bucket.tokens),
          resetTime: now + this.windowMs,
        };
      }

      await redis.set(bucketKey, JSON.stringify(bucket), "EX", Math.ceil(this.windowMs / 1000));
      return {
        allowed: false,
        remaining: 0,
        resetTime: now + Math.ceil((1 - bucket.tokens) / refillRate * 1000),
      };
    } catch (err) {
      logger.error(`Redis token bucket error: ${(err as Error).message}`);
      return { allowed: true, remaining: this.limit, resetTime: now + this.windowMs };
    }
  }
}


/**
 * Sliding window rate limiter (Redis-backed).
 * Tracks individual request timestamps for smooth rate limiting.
 */
class SlidingWindowRateLimiter {
  constructor(
    private windowMs: number,
    private limit: number,
    private keyGenerator: (req: Request) => string = keyGenerators.ip
  ) {}

  async check(req: Request): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    if (!redisConnected) {
      return { allowed: true, remaining: this.limit, resetTime: Date.now() + this.windowMs };
    }
    const key = this.keyGenerator(req);
    const windowKey = `${key}:sliding`;
    const now = Date.now();
    const windowStart = now - this.windowMs;

    try {
      await redis.multi()
        .zremrangebyscore(windowKey, 0, windowStart)
        .zcard(windowKey)
        .zadd(windowKey, now.toString(), `${now}:${Math.random()}`)
        .expire(windowKey, Math.ceil(this.windowMs / 1000))
        .exec();

      const results = await redis.zcard(windowKey);
      const count = results as number;
      const remaining = Math.max(0, this.limit - count);

      return {
        allowed: count <= this.limit,
        remaining,
        resetTime: now + this.windowMs,
      };
    } catch (err) {
      logger.error(`Redis sliding window error: ${(err as Error).message}`);
      return { allowed: true, remaining: this.limit, resetTime: now + this.windowMs };
    }
  }
}


/**
 * Composite rate limiter supporting multiple strategies and scopes.
 * Supports: fixed-window, token-bucket, sliding-window
 * Scopes: global, per-API-key, per-organization, per-endpoint
 */
class RateLimiter {
  private limiters: Array<{
    name: string;
    check: (req: Request) => Promise<{ allowed: boolean; remaining: number; resetTime: number }>;
  }> = [];

  addFixedWindow(options: RateLimitOptions) {
    const limiter = new FixedWindowRateLimiter(options.windowMs, options.limit, options.keyGenerator);
    this.limiters.push({
      name: options.message ?? "fixed-window",
      check: async (req) => {
        if (options.skip?.(req)) return { allowed: true, remaining: options.limit, resetTime: Date.now() + options.windowMs };
        return limiter.check(req);
      },
    });
    return this;
  }

  addTokenBucket(options: RateLimitOptions & { burst?: number }) {
    const limiter = new TokenBucketRateLimiter(options.windowMs, options.limit, options.keyGenerator, options.burst ?? 0);
    this.limiters.push({
      name: options.message ?? "token-bucket",
      check: async (req) => {
        if (options.skip?.(req)) return { allowed: true, remaining: options.limit, resetTime: Date.now() + options.windowMs };
        return limiter.check(req);
      },
    });
    return this;
  }

  addSlidingWindow(options: RateLimitOptions) {
    const limiter = new SlidingWindowRateLimiter(options.windowMs, options.limit, options.keyGenerator);
    this.limiters.push({
      name: options.message ?? "sliding-window",
      check: async (req) => {
        if (options.skip?.(req)) return { allowed: true, remaining: options.limit, resetTime: Date.now() + options.windowMs };
        return limiter.check(req);
      },
    });
    return this;
  }

  async checkAll(req: Request): Promise<{
    allowed: boolean;
    remaining: number;
    resetTime: number;
    limitedBy?: string;
  }> {
    let minRemaining = Infinity;
    let earliestReset = Date.now();
    let limitedBy: string | undefined;

    for (const limiter of this.limiters) {
      const result = await limiter.check(req);
      if (!result.allowed) {
        return { allowed: false, remaining: 0, resetTime: result.resetTime, limitedBy: limiter.name };
      }
      if (result.remaining < minRemaining) {
        minRemaining = result.remaining;
        limitedBy = limiter.name;
      }
      if (result.resetTime > earliestReset) {
        earliestReset = result.resetTime;
      }
    }

    return { allowed: true, remaining: minRemaining === Infinity ? 0 : minRemaining, resetTime: earliestReset };
  }
}


/**
 * Key generators for different scopes
 */
const keyGenerators = {
  ip: (req: Request) => req.ip ?? req.socket.remoteAddress ?? "unknown",
  apiKey: (req: Request) => {
    const key = req.headers["x-api-key"] ?? req.headers.authorization?.replace("Bearer ", "");
    return `apikey:${key ?? "anonymous"}`;
  },
  organization: (req: Request) => {
    const orgId = (req as any).user?.organization_id ?? req.headers["x-organization-id"];
    return `org:${orgId ?? "anonymous"}`;
  },
  endpoint: (req: Request) => `endpoint:${req.method}:${req.path}`,
  combined: (req: Request) => `${req.ip}:${req.method}:${req.path}`,
};


/**
 * Global rate limiter (fixed-window, 200 req / 15 min per IP)
 */
const globalLimiter = new RateLimiter()
  .addFixedWindow({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    keyGenerator: keyGenerators.ip,
    message: "Too many requests. Try again later.",
  });

/**
 * Auth rate limiter (token bucket, 10 req / 15 min, burst 5)
 */
const authLimiter = new RateLimiter()
  .addTokenBucket({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    burst: 5,
    keyGenerator: keyGenerators.ip,
    message: "Too many authentication attempts.",
  });

/**
 * API key rate limiter (sliding-window, 1000 req / hour per API key)
 */
const apiKeyLimiter = new RateLimiter()
  .addSlidingWindow({
    windowMs: 60 * 60 * 1000,
    limit: 1000,
    keyGenerator: keyGenerators.apiKey,
    message: "API key rate limit exceeded.",
  });

/**
 * Organization rate limiter (sliding-window, 5000 req / hour per org)
 */
const organizationLimiter = new RateLimiter()
  .addSlidingWindow({
    windowMs: 60 * 60 * 1000,
    limit: 5000,
    keyGenerator: keyGenerators.organization,
    message: "Organization rate limit exceeded.",
  });

/**
 * Endpoint rate limiter (fixed-window, 100 req / minute per endpoint)
 */
const endpointLimiter = new RateLimiter()
  .addFixedWindow({
    windowMs: 60 * 1000,
    limit: 100,
    keyGenerator: keyGenerators.endpoint,
    message: "Endpoint rate limit exceeded.",
  });


/**
 * Express middleware: global rate limiter
 */
export function globalRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleRateLimit(globalLimiter, req, res, next);
}


/**
 * Express middleware: auth rate limiter (login/register)
 */
export function authRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleRateLimit(authLimiter, req, res, next);
}


/**
 * Express middleware: API key rate limiter
 */
export function apiKeyRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleRateLimit(apiKeyLimiter, req, res, next);
}


/**
 * Express middleware: organization rate limiter
 */
export function organizationRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleRateLimit(organizationLimiter, req, res, next);
}


/**
 * Express middleware: endpoint rate limiter
 */
export function endpointRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleRateLimit(endpointLimiter, req, res, next);
}


async function handleRateLimit(
  limiter: RateLimiter,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Skip rate limiting in test environment
  if (process.env.NODE_ENV === "test") {
    return next();
  }

  try {
    const result = await limiter.checkAll(req);

    res.setHeader("X-RateLimit-Limit", String(1000));
    res.setHeader("X-RateLimit-Remaining", String(result.remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(result.resetTime / 1000)));

    if (!result.allowed) {
      return res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        success: false,
        message: result.limitedBy ?? "Rate limit exceeded",
        retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000),
      });
    }

    next();
  } catch (err) {
    logger.error(`Rate limiter error: ${(err as Error).message}`);
    next(err);
  }
}


export {
  RateLimiter,
  keyGenerators,
  globalLimiter,
  authLimiter,
  apiKeyLimiter,
  organizationLimiter,
  endpointLimiter,
};
