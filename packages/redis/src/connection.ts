import Redis from "ioredis";
import { env } from "../../../packages/shared/src/config/env.ts";


export const redis = new Redis(env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  retryStrategy: (times) => Math.min(times * 50, 2000),
  connectTimeout: 2000,
});


let redisConnected = false;


export async function connectRedis() {
  try {
    await redis.connect();
    redisConnected = true;
    console.log("Redis connected");
  } catch (err) {
    redisConnected = false;
    console.log("Redis unavailable - rate limiting will fall back to permissive mode");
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
