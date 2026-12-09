
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../../packages/shared/utils/AppError.ts";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    return next(err);
  }

  const isOperational = err instanceof AppError;

  const statusCode = isOperational
    ? (err as AppError).statusCode
    : 500;

  const message = isOperational
    ? err.message
    : "Internal server error";

  if (!isOperational) {
    console.error(err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
