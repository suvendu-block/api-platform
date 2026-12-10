// Developer Portal - Dashboard for API developers
// This is a placeholder for a frontend application (React/Vue/etc.)
// that would interact with the control plane API.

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
  ],
};

console.log("Developer Portal initialized", developerPortalConfig);
