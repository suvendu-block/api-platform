import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET ?? "dev-internal-secret-change-me";

async function registerAndLogin(request: any, suffix: string) {
  const email = `resilienceuser${suffix}@example.com`;
  const password = "password123";

  const registerRes = await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Resilience Test User", email, password },
  });
  expect(registerRes.status()).toBe(201);
  const userId = (await registerRes.json()).data.id;

  const loginRes = await request.post(`${BASE_URL}/users/login`, {
    data: { email, password },
  });
  expect(loginRes.status()).toBe(200);
  const accessToken = (await loginRes.json()).data.tokens.accessToken as string;

  return { accessToken, userId };
}

test.describe("Phase 11 — Developer Portal", () => {
  test("GET /portal/ serves the dashboard shell", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/portal/`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("Developer Portal");
    expect(html).toContain("Playground");
    expect(html).toContain("Getting Started");
  });

  test("portal assets are served (app.js, styles.css)", async ({ request }) => {
    const js = await request.get(`${BASE_URL}/portal/app.js`);
    expect(js.status()).toBe(200);
    const jsText = await js.text();
    expect(jsText).toContain("/analytics/overview");
    expect(jsText).toContain("portal_token");

    const css = await request.get(`${BASE_URL}/portal/styles.css`);
    expect(css.status()).toBe(200);
    expect(css.headers()["content-type"]).toContain("css");
  });
});

test.describe("Phase 12 — Resilience, Tracing & Isolation", () => {
  test("correlation id is propagated when provided", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/health`, {
      headers: { "x-request-id": "test-correlation-123" },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["x-request-id"]).toBe("test-correlation-123");
    expect(response.headers()["x-trace-id"]).toBeTruthy();
    expect(response.headers()["traceparent"]).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
  });

  test("correlation id and trace id are generated when absent", async ({ request }) => {
    const first = await request.get(`${BASE_URL}/health`);
    const second = await request.get(`${BASE_URL}/health`);
    const firstId = first.headers()["x-request-id"];
    const secondId = second.headers()["x-request-id"];
    expect(firstId).toBeTruthy();
    expect(secondId).toBeTruthy();
    expect(firstId).not.toBe(secondId);
    expect(first.headers()["x-trace-id"]).toMatch(/^[0-9a-f]{32}$/);
  });

  test("inbound W3C traceparent trace id is preserved", async ({ request }) => {
    const traceId = "0123456789abcdef0123456789abcdef";
    const response = await request.get(`${BASE_URL}/health`, {
      headers: { traceparent: `00-${traceId}-0123456789abcdef-01` },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["x-trace-id"]).toBe(traceId);
    expect(response.headers()["traceparent"]).toContain(traceId);
  });

  test("internal endpoints require the internal secret", async ({ request }) => {
    const missing = await request.get(`${BASE_URL}/internal/health`);
    expect(missing.status()).toBe(401);

    const wrong = await request.get(`${BASE_URL}/internal/health`, {
      headers: { "x-internal-secret": "definitely-wrong-secret" },
    });
    expect(wrong.status()).toBe(401);
    const wrongBody = await wrong.json();
    expect(wrongBody.message).toContain("Internal authentication required");

    const ok = await request.get(`${BASE_URL}/internal/health`, {
      headers: { "x-internal-secret": INTERNAL_SECRET },
    });
    expect(ok.status()).toBe(200);
    const body = await ok.json();
    expect(body.data.database_up).toBe(true);
    expect(body.data).toHaveProperty("redis_connected");
  });

  test("internal job triggers run with the internal secret", async ({ request }) => {
    const headers = { "x-internal-secret": INTERNAL_SECRET };

    const processRes = await request.post(`${BASE_URL}/internal/events/process`, {
      headers,
      data: { limit: 10 },
    });
    expect(processRes.status()).toBe(200);
    expect((await processRes.json()).data).toHaveProperty("processed");

    const aggregationRes = await request.post(`${BASE_URL}/internal/jobs/usage-aggregation`, {
      headers,
      data: {},
    });
    expect(aggregationRes.status()).toBe(200);
    expect((await aggregationRes.json()).data).toHaveProperty("rows_written");
  });

  test("tenant isolation: analytics for another organization is empty", async ({ request }) => {
    const owner = await registerAndLogin(request, String(Date.now()));
    const ownerHeaders = { Authorization: `Bearer ${owner.accessToken}` };

    const orgRes = await request.post(`${BASE_URL}/organizations`, {
      headers: ownerHeaders,
      data: { name: "Isolation Org", slug: `isolation-org-${Date.now()}` },
    });
    expect(orgRes.status()).toBe(201);
    const organizationId = (await orgRes.json()).data.id;

    // Owner generates org-attributed usage.
    const usageRes = await request.get(`${BASE_URL}/api-keys`, {
      headers: { ...ownerHeaders, "x-organization-id": organizationId },
    });
    expect(usageRes.status()).toBe(200);

    const outsider = await registerAndLogin(request, `${Date.now()}e`);
    const outsiderOverview = await request.get(
      `${BASE_URL}/analytics/overview?organization_id=${organizationId}`,
      { headers: { Authorization: `Bearer ${outsider.accessToken}` } }
    );
    expect(outsiderOverview.status()).toBe(200);
    expect((await outsiderOverview.json()).data.total_requests).toBe(0);
  });
});

test.describe("Phase 13 — Observability & Metrics", () => {
  test("GET /metrics exposes Prometheus text format", async ({ request }) => {
    // Ensure at least some tracked usage exists.
    await request.get(`${BASE_URL}/apis/published`);

    const response = await request.get(`${BASE_URL}/metrics`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const text = await response.text();
    expect(text).toContain("# HELP api_platform_http_requests_total");
    expect(text).toContain("api_platform_http_requests_total");
    expect(text).toContain("api_platform_database_up 1");
    expect(text).toContain("api_platform_events_pending");
  });

  test("GET /metrics?format=json returns the structured snapshot", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/metrics?format=json`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.database_up).toBe(1);
    expect(body.data.total_requests).toBeGreaterThanOrEqual(1);
    expect(body.data).toHaveProperty("requests_by_status_class");
    expect(body.data).toHaveProperty("events_by_status");
    expect(Array.isArray(body.data.circuit_breakers)).toBe(true);
  });

  test("GET /health reports control plane status", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/health`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
  });
});
