import express, { type Request, type Response, type NextFunction } from "express";
import { env } from "../../../packages/shared/src/config/env.ts";
import { logger } from "../../../packages/logger/src/logger.ts";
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

    const response = await fetch(targetUrl.toString(), {
      method: req.method,
      headers: {
        "x-forwarded-host": env.CLIENT_URL ?? req.headers.host ?? "",
      },
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
    });

    res.status(response.status);

    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() !== "transfer-encoding" && key.toLowerCase() !== "connection") {
        res.setHeader(key, value);
      }
    }

    const body = await response.arrayBuffer();
    res.send(Buffer.from(body));
  } catch (err) {
    next(err);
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
