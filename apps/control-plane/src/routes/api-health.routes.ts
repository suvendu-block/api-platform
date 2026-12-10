import { Router } from "express";
import * as apiHealthController from "../modules/api-health/api-health.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All API health routes require authentication
router.post("/:id/check", authenticate, apiHealthController.checkApiHealth);
router.get("/:id/status", authenticate, apiHealthController.getApiHealthStatus);
router.get(
  "/:id/history",
  authenticate,
  apiHealthController.getApiHealthHistory
);

export default router;
