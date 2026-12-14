import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";


export interface TracedRequest extends Request {
  correlationId?: string;
  traceId?: string;
  spanId?: string;
}

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex");
}

/**
 * Correlation ID + distributed tracing propagation middleware.
 * - Accepts inbound x-request-id / traceparent, otherwise generates them.
 * - Sets x-request-id, x-trace-id and traceparent response headers.
 * - Downstream calls should forward these headers (gateways/webhooks do).
 */
export function correlationAndTracing(
  req: TracedRequest,
  res: Response,
  next: NextFunction
) {
  const incomingId = req.headers["x-request-id"];
  const correlationId =
    (typeof incomingId === "string" && incomingId.trim()) || crypto.randomUUID();

  let traceId: string;
  let spanId = randomHex(8);
  let traceFlags = "01";

  const traceparent = req.headers["traceparent"];
  if (typeof traceparent === "string") {
    const parts = traceparent.split("-");
    // W3C traceparent: version-traceid-spanid-flags
    if (parts.length === 4 && parts[1] && /^[0-9a-f]{32}$/i.test(parts[1])) {
      traceId = parts[1];
      if (parts[3]) traceFlags = parts[3];
    } else {
      traceId = randomHex(16);
    }
  } else {
    traceId = randomHex(16);
  }

  req.correlationId = correlationId;
  req.traceId = traceId;
  req.spanId = spanId;

  res.setHeader("x-request-id", correlationId);
  res.setHeader("x-trace-id", traceId);
  res.setHeader("traceparent", `00-${traceId}-${spanId}-${traceFlags}`);

  next();
}
