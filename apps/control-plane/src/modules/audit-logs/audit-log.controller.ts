
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as auditLogService from "./audit-log.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import {
  auditLogQuerySchema,
  auditLogIdSchema,
} from "./audit-log.validators.ts";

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

// Get audit logs
export async function getAuditLogs(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(auditLogQuerySchema, { query: req.query }, res)) return;

    const logs = await auditLogService.getAuditLogs({
      userId: req.query.user_id as string | undefined,
      organizationId: req.query.organization_id as string | undefined,
      action: req.query.action as string | undefined,
      resourceType: req.query.resource_type as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      offset: req.query.offset ? Number(req.query.offset) : undefined,
    });

    return res.status(200).json({
      success: true,
      message: "Audit logs fetched successfully",
      data: logs,
    });
  } catch (error) {
    next(error);
  }
}

// Get audit log by ID
export async function getAuditLogById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(auditLogIdSchema, { params: req.params }, res)) return;

    const logs = await auditLogService.getAuditLogs({
      limit: 1,
      offset: 0,
    });

    const log = logs.find((l) => l.id === req.params.id);

    if (!log) {
      return res.status(404).json({
        success: false,
        message: "Audit log not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Audit log fetched successfully",
      data: log,
    });
  } catch (error) {
    next(error);
  }
}
