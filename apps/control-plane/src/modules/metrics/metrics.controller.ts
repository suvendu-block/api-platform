import type { Request, Response, NextFunction } from "express";
import * as metricsService from "./metrics.service.ts";


// GET /metrics - public Prometheus scrape endpoint
export async function prometheusMetrics(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const format = String(req.query.format ?? "");
    if (format === "json") {
      const data = await metricsService.getMetrics();
      return res.status(200).json({ success: true, data });
    }
    const text = await metricsService.getPrometheusMetrics();
    return res
      .status(200)
      .set("content-type", "text/plain; version=0.0.4; charset=utf-8")
      .send(text);
  } catch (error) {
    next(error);
  }
}
