import type { Request, Response, NextFunction } from "express";



/// maintenance mode middleware
export function maintenanceMode(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (process.env.MAINTENANCE_MODE !== "true") {
    next();
    return;
  }

  res.status(503).json({
    success: false,
    message: "Service temporarily unavailable.",
  });
}