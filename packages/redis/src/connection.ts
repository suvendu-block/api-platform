import Redis from "ioredis";
import { env } from "../../../packages/shared/src/config/env.ts";


export const redis = new Redis(env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  retryStrategy: (times) => Math.min(times * 50, 2000),
  connectTimeout: 2000,
});


let redisConnected = false;
let redisUnavailableLogged = false;


/**
 * Redis is optional: rate limiting and response caching fall back to
 * permissive mode while it's unavailable. Log the first failure only and
 * swallow the rest so ioredis doesn't flood the console with
 * "[ioredis] Unhandled error event" on every reconnect attempt.
 */
function logRedisUnavailable(err?: unknown) {
  if (redisUnavailableLogged) return;
  redisUnavailableLogged = true;
  const reason = err instanceof Error ? ` (${err.message})` : "";
  console.log(
    `Redis unavailable${reason} - rate limiting will fall back to permissive mode`
  );
}

redis.on("error", logRedisUnavailable);


export async function connectRedis() {
  try {
    await redis.connect();
    redisConnected = true;
    console.log("Redis connected");
  } catch (err) {
    redisConnected = false;
    logRedisUnavailable(err);
  }
}


export async function disconnectRedis() {
  try {
    await redis.quit();
  } catch (err) {
    // ignore
  }
}


export { redisConnected };


export default redis;
