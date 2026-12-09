import type { Request, Response, NextFunction } from "express";



/// request time 
export function requestTimeout(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setTimeout(30_000, () => {
    if (!res.headersSent) {
      res.status(408).json({
        success: false,
        message: "Request timeout",
      });
    }
  });

  next();
}