import type { Request, Response, NextFunction } from "express";
import * as analyticsRepository from "../modules/analytics/analytics.repository.ts";


interface TrackedRequest extends Request {
  user?: { id: string; email?: string; role?: string };
  apiKey?: { id: string; user_id: string; organization_id: string | null };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}


/**
 * Normalize a path for grouping: UUID segments become :id so usage
 * aggregates per endpoint pattern instead of per concrete resource.
 */
function normalizeEndpoint(path: string): string {
  return path
    .split("/")
    .map((segment) => (UUID_REGEX.test(segment) ? ":id" : segment))
    .join("/");
}


function extractApiId(req: TrackedRequest, fullPath: string): string | null {
  const params = (req.params ?? {}) as Record<string, string | undefined>;
  if (isUuid(params.apiId)) return params.apiId;

  // Routes are mounted as /apis/:id/... so the second segment may be an api id
  const segments = fullPath.split("/").filter(Boolean);
  if (segments[0] === "apis" && isUuid(segments[1])) return segments[1];

  if (isUuid(params.id) && fullPath.startsWith("/apis/")) return params.id;
  return null;
}


function extractOrganizationIdFromPath(fullPath: string): string | null {
  const segments = fullPath.split("/").filter(Boolean);
  if (segments[0] === "organizations" && isUuid(segments[1])) return segments[1];
  return null;
}

function getBodySize(body: unknown): number {
  if (body === undefined || body === null) return 0;
  if (Buffer.isBuffer(body)) return body.length;
  if (typeof body === "string") return Buffer.byteLength(body);
  try {
    return Buffer.byteLength(JSON.stringify(body));
  } catch {
    return 0;
  }
}


/**
 * Usage tracking middleware — captures request metadata (method, path,
 * status code, latency, bandwidth, caller identity) and persists it to
 * usage_records after the response finishes. Fire-and-forget: tracking
 * failures never affect the response.
 */
export function usageTracking(
  req: TrackedRequest,
  res: Response,
  next: NextFunction
) {
  // Skip analytics queries themselves, metrics/internal endpoints,
  // portal assets, billing provider callbacks, and health checks.
  if (
    req.path.startsWith("/analytics") ||
    req.path.startsWith("/metrics") ||
    req.path.startsWith("/internal") ||
    req.path.startsWith("/portal") ||
    req.path.startsWith("/billing/webhook") ||
    req.path === "/health" ||
    req.path === "/favicon.ico"
  ) {
    return next();
  }

  // Capture the full path now: routers strip their mount prefix from
  // req.url during routing, so req.path is unreliable by finish time.
  const fullPath = req.path;

  const startTime = Date.now();
  let responseBytes = 0;

  const originalSend = res.send.bind(res);
  res.send = function (body: any) {
    responseBytes = getBodySize(body);
    return originalSend(body);
  };

  res.on("finish", () => {
    try {
      const latencyMs = Date.now() - startTime;

    const contentLength = req.headers["content-length"];
    const requestBytes = contentLength
      ? Number(contentLength) || 0
      : getBodySize(req.body);

    const headerOrgId = req.headers["x-organization-id"];
    const paramOrgId = (req.params as Record<string, string | undefined>)
      ?.organizationId;

    const apiKey = req.apiKey;
    const userId = req.user?.id ?? apiKey?.user_id ?? null;
    const organizationId =
      apiKey?.organization_id ??
      (isUuid(headerOrgId) ? headerOrgId : null) ??
      (isUuid(paramOrgId) ? paramOrgId : null) ??
      extractOrganizationIdFromPath(fullPath);

    analyticsRepository
      .insertUsageRecord({
        user_id: userId,
        organization_id: organizationId,
        api_key_id: apiKey?.id ?? null,
        api_id: extractApiId(req, fullPath),
        method: req.method,
        path: fullPath,
        endpoint: normalizeEndpoint(fullPath),
        status_code: res.statusCode,
        latency_ms: latencyMs,
        request_bytes: requestBytes,
        response_bytes: responseBytes,
        ip_address: req.ip ?? req.socket?.remoteAddress ?? null,
        user_agent: req.get("User-Agent") ?? null,
      })
      .catch(() => {
        // Ignore errors from usage tracking
      });
    } catch {
      // Tracking must never crash the server (e.g. req.params may be
      // undefined for unmatched routes).
    }
  });

  next();
}
