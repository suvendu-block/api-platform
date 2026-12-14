import pino from "pino";


const validLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];
const envLevel = process.env.LOG_LEVEL;
const level = validLevels.includes(envLevel ?? "") ? envLevel : "info";


/// Logger configuration for the application.
export const logger = pino({
  level,

  transport:
    process.env.NODE_ENV !== "production"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
          },
        }
      : undefined,

  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "req.headers.x-api-key",
    "req.headers.x-internal-secret",
    "req.headers.x-billing-signature",
    "req.body.password",
    "req.body.password_hash",
    "req.body.secret",
    "req.body.signing_secret",
    "req.body.plain_text",
  ],
});
