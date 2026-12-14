import type { Request, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "./authenticate.ts";
import * as auditLogService from "../modules/audit-logs/audit-log.service.ts";


/// Audit logging middleware - automatically logs API requests
export function auditLogger(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  // Skip logging for audit log endpoints themselves to avoid recursion,
  // plus high-volume/non-user surfaces.
  if (
    req.path.startsWith("/audit-logs") ||
    req.path.startsWith("/metrics") ||
    req.path.startsWith("/internal") ||
    req.path.startsWith("/portal")
  ) {
    return next();
  }

  // Capture the original res.json to capture response details
  const originalJson = res.json.bind(res);
  const startTime = Date.now();

  res.json = function (body: any) {
    const duration = Date.now() - startTime;

    // Log asynchronously (fire and forget)
    auditLogService.logAuditEvent({
      user_id: req.user?.id ?? null,
      organization_id: null,
      action: `${req.method} ${req.path}`,
      resource_type: "api_request",
      resource_id: undefined,
      details: {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: duration,
        responseBody: body,
      },
      ip_address: req.ip ?? req.socket?.remoteAddress ?? null,
      user_agent: req.get("User-Agent") ?? null,
    }).catch(() => {
      // Ignore errors from audit logging
    });

    return originalJson(body);
  };

  next();
}
