import type { Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "./authenticate.js";




/// Authorize middleware
export function authorize(...allowedRoles: string[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const userRole = req.user?.role;

    if (!userRole || !allowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: "You don't have permission",
      });
    }

    next();
  };
}