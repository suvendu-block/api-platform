import { Router } from "express";
import * as analyticsController from "../modules/analytics/analytics.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All analytics routes require authentication.
// Visibility is scoped in the repository to the caller's own
// usage plus usage in their organizations.
router.use(authenticate);

router.get("/overview", analyticsController.getOverview);
router.get("/usage", analyticsController.getGroupedUsage);
router.get("/latency", analyticsController.getLatencyStats);
router.get("/status-codes", analyticsController.getStatusCodeDistribution);
router.get("/bandwidth", analyticsController.getBandwidth);
router.get("/history", analyticsController.getHistory);
router.get("/summaries", analyticsController.getDailySummaries);
router.post("/aggregate", analyticsController.aggregateUsage);

export default router;
