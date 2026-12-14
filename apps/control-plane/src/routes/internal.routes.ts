import { Router } from "express";
import * as eventService from "../modules/events/event.service.ts";
import * as billingService from "../modules/billing/billing.service.ts";
import * as metricsService from "../modules/metrics/metrics.service.ts";
import { internalAuth } from "../middleware/internalAuth.ts";
import { redisConnected } from "../../../../packages/redis/src/connection.ts";
import pool from "../../../../packages/database/src/connection.ts";

const router = Router();

router.use(internalAuth);

// GET /internal/health
router.get("/health", async (_req, res, next) => {
  try {
    let databaseUp = true;
    try {
      await pool.query("SELECT 1");
    } catch {
      databaseUp = false;
    }
    const stats = databaseUp ? await eventService.getStats() : { total: 0, by_status: {} };
    return res.status(200).json({
      success: true,
      data: {
        status: databaseUp ? "ok" : "degraded",
        database_up: databaseUp,
        redis_connected: redisConnected,
        events: stats,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /internal/events/process
router.post("/events/process", async (req, res, next) => {
  try {
    const limit = typeof req.body?.limit === "number" ? req.body.limit : 50;
    const result = await eventService.runEventProcessingJob(limit);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// POST /internal/jobs/usage-aggregation
router.post("/jobs/usage-aggregation", async (_req, res, next) => {
  try {
    const result = await eventService.runUsageAggregationJob();
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// POST /internal/jobs/billing-invoices
router.post("/jobs/billing-invoices", async (_req, res, next) => {
  try {
    const result = await eventService.runScheduledJob("billing_invoices", async () => {
      return billingService.generateDueInvoices();
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// GET /internal/metrics
router.get("/metrics", async (_req, res, next) => {
  try {
    const data = await metricsService.getMetrics();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

export default router;
