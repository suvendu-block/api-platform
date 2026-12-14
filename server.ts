import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import pool from "./packages/database/src/connection.ts";
import userRoutes from "./apps/control-plane/src/routes/user.routes.ts";
import organizationRoutes from "./apps/control-plane/src/routes/organization.routes.ts";
import organizationSettingsRoutes from "./apps/control-plane/src/routes/organization-settings.routes.ts";
import apiRoutes from "./apps/control-plane/src/routes/api.routes.ts";
import auditLogRoutes from "./apps/control-plane/src/routes/audit-logs.routes.ts";
import apiHealthRoutes from "./apps/control-plane/src/routes/api-health.routes.ts";
import apiKeyRoutes from "./apps/control-plane/src/routes/api-keys.routes.ts";
import analyticsRoutes from "./apps/control-plane/src/routes/analytics.routes.ts";
import notificationRoutes from "./apps/control-plane/src/routes/notifications.routes.ts";
import webhookRoutes from "./apps/control-plane/src/routes/webhooks.routes.ts";
import eventRoutes from "./apps/control-plane/src/routes/events.routes.ts";
import billingRoutes from "./apps/control-plane/src/routes/billing.routes.ts";
import metricsRoutes from "./apps/control-plane/src/routes/metrics.routes.ts";
import internalRoutes from "./apps/control-plane/src/routes/internal.routes.ts";
import { errorHandler } from "./apps/control-plane/src/middleware/ErrorHandler.ts";
import { logger } from "./packages/logger/src/logger.ts";
import { auditLogger } from "./apps/control-plane/src/middleware/auditLogger.ts";
import { usageTracking } from "./apps/control-plane/src/middleware/usageTracking.ts";
import { correlationAndTracing } from "./apps/control-plane/src/middleware/correlationId.ts";
import { quotaGuard } from "./apps/control-plane/src/middleware/quotaGuard.ts";
import { connectRedis, disconnectRedis, redisConnected } from "./packages/redis/src/connection.ts";
import {
  globalRateLimit,
  authRateLimit,
  apiKeyRateLimit,
  organizationRateLimit,
  endpointRateLimit,
} from "./apps/control-plane/src/middleware/rateLimmter.ts";
import { responseCache } from "./apps/control-plane/src/middleware/responseCache.ts";


dotenv.config();


const app = express();

app.use(helmet());
app.use(cors());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      // Capture the raw body for HMAC-verified provider callbacks.
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
    },
  })
);

// Phase 12: correlation IDs + W3C trace context on every request
app.use(correlationAndTracing);

app.use(pinoHttp({ logger }));
app.use(auditLogger);

// Phase 7: capture usage metadata for analytics (fire-and-forget on finish)
app.use(usageTracking);

// Global rate limiter (applies to all routes)
app.use(globalRateLimit);

// Response caching for GET/HEAD requests (never for private/live surfaces)
app.use(
  responseCache({
    ttl: 300,
    skip: (req) =>
      req.path.startsWith("/metrics") ||
      req.path.startsWith("/internal") ||
      req.path.startsWith("/portal") ||
      req.path.startsWith("/events") ||
      req.path.startsWith("/notifications") ||
      req.path.startsWith("/webhooks") ||
      req.path.startsWith("/billing"),
  })
);

app.use("/users", authRateLimit, userRoutes);
app.use("/organizations", organizationRateLimit, organizationRoutes);
app.use("/organizations/:organizationId/settings", organizationRateLimit, organizationSettingsRoutes);
app.use("/apis", quotaGuard, apiKeyRateLimit, endpointRateLimit, apiRoutes);
app.use("/audit-logs", organizationRateLimit, auditLogRoutes);
app.use("/apis/:apiId/health", apiHealthRoutes);
app.use("/api-keys", apiKeyRateLimit, apiKeyRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/notifications", notificationRoutes);
app.use("/webhooks", webhookRoutes);
app.use("/events", eventRoutes);
app.use("/billing", billingRoutes);
app.use("/metrics", metricsRoutes);
app.use("/internal", internalRoutes);

// Phase 11: developer portal (static dashboard) mounted on the control plane.
// The same assets are served standalone by apps/developer-portal on PORTAL_PORT.
app.use("/portal", express.static(path.resolve("apps/developer-portal/public")));

app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "API platform control plane is healthy",
    data: { redis_connected: redisConnected },
  });
});

app.use(errorHandler);


/// port configuration
const PORT = process.env.PORT || 3000;


/// server start function 
const serverStart = async () => {

    try {
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        })
    } catch (error) {
        console.error("Error from serverStart function: ", error);
    }
};


/// db connection test function
const initializeDatabase = async () => {
  try {
    const fs = await import("fs");
    const path = await import("path");
    const schemaPath = path.resolve(
      "database/schema.sql"
    );
    const schema = fs.readFileSync(schemaPath, "utf8");
    await pool.query(schema);
    console.log("Database schema initialized");
  } catch (error) {
    console.error("Database schema initialization error: ", error);
  }
};

const dbConnectionTest = async () => {
  try {
    const client = await pool.connect();
    console.log("Database connection successful");
    client.release();
  } catch (error) {
    console.error("Database connection error: ", error);
  }
};

await connectRedis();
await initializeDatabase();
dbConnectionTest();


/// server start call
serverStart();

// Graceful shutdown
process.on("SIGTERM", async () => {
  await disconnectRedis();
  pool.end();
  process.exit(0);
});

process.on("SIGINT", async () => {
  await disconnectRedis();
  pool.end();
  process.exit(0);
});
