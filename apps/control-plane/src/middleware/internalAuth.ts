import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { env } from "../../../../packages/shared/src/config/env.ts";


export function getInternalSecret(): string {
  return env.INTERNAL_SERVICE_SECRET ?? "dev-internal-secret-change-me";
}

function secretsMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Internal service authentication.
 * Worker/gateway-to-control-plane calls must present
 * `x-internal-secret: <INTERNAL_SERVICE_SECRET>`.
 */
export function internalAuth(req: Request, res: Response, next: NextFunction) {
  const provided = req.headers["x-internal-secret"];
  if (typeof provided !== "string" || !secretsMatch(provided, getInternalSecret())) {
    return res.status(401).json({
      success: false,
      message: "Internal authentication required",
    });
  }
  next();
}
