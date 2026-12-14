import { Router } from "express";
import * as metricsController from "../modules/metrics/metrics.controller.ts";

const router = Router();

router.get("/", metricsController.prometheusMetrics);

export default router;
