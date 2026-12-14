import express from "express";
import path from "path";
import { logger } from "../../../packages/logger/src/logger.ts";

// Developer Portal - Dashboard for API developers.
// Serves the static portal in ./public and can also be mounted on the
// control plane at /portal (see server.ts). Standalone: bun run this file.

export const developerPortalConfig = {
  title: "API Platform Developer Portal",
  version: "1.0.0",
  apiBaseUrl: process.env.CONTROL_PLANE_URL || "http://localhost:5000",
  features: [
    "api_registration",
    "api_key_management",
    "usage_analytics",
    "subscription_management",
    "webhook_configuration",
    "event_monitoring",
    "billing_dashboard",
  ],
};

export function createPortalApp() {
  const app = express();
  app.use(express.static(path.resolve("apps/developer-portal/public")));
  app.get("/health", (_req, res) => {
    res.status(200).json({ success: true, message: "Developer portal is healthy" });
  });
  return app;
}

const entryPoint = (process.argv[1] ?? "").replace(/\\/g, "/");
const isMain = entryPoint.endsWith("apps/developer-portal/src/index.ts");
if (isMain) {
  const PORT = Number(process.env.PORTAL_PORT || 5173);
  const app = createPortalApp();
  app.listen(PORT, () => {
    logger.info(`Developer Portal running on port ${PORT}`);
  });
}
