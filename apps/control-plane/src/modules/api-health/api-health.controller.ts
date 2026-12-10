
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as apiHealthService from "./api-health.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import { apiHealthQuerySchema } from "./api-health.validators.ts";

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

// Check API health
export async function checkApiHealth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const health = await apiHealthService.checkApiHealth(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "Health check completed",
      data: health,
    });
  } catch (error) {
    next(error);
  }
}

// Get API health status (latest)
export async function getApiHealthStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const health = await apiHealthService.getApiHealthStatus(
      req.params.id as string
    );

    return res.status(200).json({
      success: true,
      message: "API health status fetched successfully",
      data: health,
    });
  } catch (error) {
    next(error);
  }
}

// Get API health history
export async function getApiHealthHistory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiHealthQuerySchema, { query: req.query }, res)) return;

    const history = await apiHealthService.getApiHealthHistory(
      req.params.id as string,
      req.query.limit ? Number(req.query.limit) : undefined
    );

    return res.status(200).json({
      success: true,
      message: "API health history fetched successfully",
      data: history,
    });
  } catch (error) {
    next(error);
  }
}
