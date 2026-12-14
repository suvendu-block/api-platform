import "dotenv/config";
import { z } from "zod";


// env schema 
const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().default(5000),

  DATABASE_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32),

  JWT_REFRESH_SECRET: z.string().min(32),

  CLIENT_URL: z.string().url(),
  
  REDIS_PASSWORD: z.string().min(32),

  REDIS_URL: z.string().url().optional(),


  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  MAINTENANCE_MODE: z
    .enum(["true", "false"])
    .default("false"),

  INTERNAL_SERVICE_SECRET: z.string().min(8).optional(),

  BILLING_WEBHOOK_SECRET: z.string().min(8).optional(),
});


// parse and validate environment variables
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment variables:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;
