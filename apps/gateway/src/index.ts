import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import { env } from "../../../packages/shared/src/config/env.ts";
import { logger } from "../../../packages/logger/src/logger.ts";
import {
  CircuitOpenError,
  getCircuitBreaker,
} from "../../../packages/shared/src/utils/circuitBreaker.ts";
import { apiKeyAuth } from "../../control-plane/src/middleware/apiKeyAuth.ts";
import { errorHandler } from "../../control-plane/src/middleware/ErrorHandler.ts";
import { authenticate } from "../../control-plane/src/middleware/authenticate.ts";


const app = express();

app.use(express.json());


interface RegisteredRoute {
  id: string;
  path: string;
  method: string;
  upstreamUrl: string;
  apiKey?: string;
  scopes?: string[];
}

const routeRegistry: Map<string, RegisteredRoute> = new Map();


export function registerRoute(route: RegisteredRoute) {
  routeRegistry.set(route.id, route);
}


export function unregisterRoute(id: string) {
  routeRegistry.delete(id);
}


const UPSTREAM_TIMEOUT_MS = 10_000;

async function proxyRequest(
  route: RegisteredRoute,
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const targetUrl = new URL(
      `${route.upstreamUrl}${req.path}${req.url.includes("?") ? "?" + req.url.split("?")[1] : ""}`
    );

    const correlationId =
      (typeof req.headers["x-request-id"] === "string" && req.headers["x-request-id"]) ||
      crypto.randomUUID();
    const traceparent = req.headers["traceparent"];

    const breaker = getCircuitBreaker(targetUrl.hostname, {
      failureThreshold: 3,
      resetTimeoutMs: 30_000,
    });

    const headers: Record<string, string> = {
      "x-forwarded-host": env.CLIENT_URL ?? req.headers.host ?? "",
      "x-request-id": correlationId,
    };
    if (traceparent) headers["traceparent"] = traceparent as string;
    if (req.headers.authorization) headers["authorization"] = req.headers.authorization;
    if (req.headers["x-api-key"]) headers["x-api-key"] = req.headers["x-api-key"] as string;
    if (req.headers["x-organization-id"])
      headers["x-organization-id"] = req.headers["x-organization-id"] as string;
    if (req.headers["content-type"]) headers["content-type"] = req.headers["content-type"] as string;

    const hasBody = req.method !== "GET" && req.method !== "HEAD" && req.body !== undefined;

    const response = await breaker.execute(async () => {
      return fetch(targetUrl.toString(), {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body) : undefined,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    });

    res.status(response.status);
    res.setHeader("x-request-id", correlationId);

    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() !== "transfer-encoding" && key.toLowerCase() !== "connection") {
        res.setHeader(key, value);
      }
    }

    const body = await response.arrayBuffer();
    res.send(Buffer.from(body));
  } catch (err) {
    if (err instanceof CircuitOpenError) {
      return res.status(503).json({
        success: false,
        message: "Upstream temporarily unavailable (circuit breaker open)",
      });
    }
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    logger.error(
      `Gateway proxy error for ${req.method} ${req.path}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    return res.status(502).json({
      success: false,
      message: isTimeout ? "Bad gateway: upstream timed out" : "Bad gateway: upstream unavailable",
    });
  }
}


export function gatewayRouter(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const path = req.path;
  const method = req.method.toUpperCase();

  for (const [, route] of routeRegistry) {
    const routeRegex = new RegExp(`^${route.path}`);
    const methodMatch = route.method === "*" || route.method === method;

    if (routeRegex.test(path) && methodMatch) {
      if (route.apiKey) {
        return apiKeyAuth({
          requiredScope: route.scopes?.[0],
        })(req, res, next);
      }

      return proxyRequest(route, req, res, next);
    }
  }

  res.status(404).json({
    success: false,
    message: "No matching route found",
  });
}


app.use(gatewayRouter);

app.use(errorHandler);


const PORT = process.env.GATEWAY_PORT || 8080;

app.listen(PORT, () => {
  logger.info(`API Gateway running on port ${PORT}`);
});

export {};
