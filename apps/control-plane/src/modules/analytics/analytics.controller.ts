import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as analyticsService from "./analytics.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import type { AnalyticsFilters, Granularity, GroupBy } from "./analytics.model.ts";
import {
  aggregateBodySchema,
  groupedUsageQuerySchema,
  historyQuerySchema,
  overviewQuerySchema,
} from "./analytics.validators.ts";


// Validate request against a Zod schema; returns false and sends 400 if invalid
function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

function buildFilters(req: AuthenticatedRequest): AnalyticsFilters {
  const q = req.query as Record<string, string | undefined>;
  return {
    userId: req.user!.id,
    organization_id: q.organization_id,
    api_key_id: q.api_key_id,
    api_id: q.api_id,
    from: q.from,
    to: q.to,
  };
}

// GET /analytics/overview
export async function getOverview(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(overviewQuerySchema, { query: req.query }, res)) return;
    const data = await analyticsService.getOverview(buildFilters(req));
    return res.status(200).json({
      success: true,
      message: "Usage overview fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/usage?group_by=endpoint|api_key|api|status|day|organization|user
export async function getGroupedUsage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(groupedUsageQuerySchema, { query: req.query }, res)) return;
    const groupBy = ((req.query.group_by as GroupBy | undefined) ?? "endpoint") as GroupBy;
    const data = await analyticsService.getGroupedUsage(buildFilters(req), groupBy);
    return res.status(200).json({
      success: true,
      message: "Grouped usage fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/latency
export async function getLatencyStats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(overviewQuerySchema, { query: req.query }, res)) return;
    const data = await analyticsService.getLatencyStats(buildFilters(req));
    return res.status(200).json({
      success: true,
      message: "Latency stats fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/status-codes
export async function getStatusCodeDistribution(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(overviewQuerySchema, { query: req.query }, res)) return;
    const data = await analyticsService.getStatusCodeDistribution(buildFilters(req));
    return res.status(200).json({
      success: true,
      message: "Status code distribution fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/bandwidth
export async function getBandwidth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(overviewQuerySchema, { query: req.query }, res)) return;
    const data = await analyticsService.getBandwidth(buildFilters(req));
    return res.status(200).json({
      success: true,
      message: "Bandwidth stats fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/history?granularity=day|hour
export async function getHistory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(historyQuerySchema, { query: req.query }, res)) return;
    const granularity = ((req.query.granularity as Granularity | undefined) ?? "day") as Granularity;
    const data = await analyticsService.getHistory(buildFilters(req), granularity);
    return res.status(200).json({
      success: true,
      message: "Usage history fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// GET /analytics/summaries
export async function getDailySummaries(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(overviewQuerySchema, { query: req.query }, res)) return;
    const data = await analyticsService.getDailySummaries(buildFilters(req));
    return res.status(200).json({
      success: true,
      message: "Daily summaries fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// POST /analytics/aggregate - trigger aggregation of raw records into summaries
export async function aggregateUsage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(aggregateBodySchema, { body: req.body ?? {} }, res)) return;
    const data = await analyticsService.aggregateUsage(req.body?.from, req.body?.to);
    return res.status(200).json({
      success: true,
      message: "Usage aggregation completed",
      data,
    });
  } catch (error) {
    next(error);
  }
}
