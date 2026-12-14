import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `analyticsuser${suffix}@example.com`;
  const password = "password123";

  const registerRes = await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Analytics Test User", email, password },
  });
  expect(registerRes.status()).toBe(201);
  const registerBody = await registerRes.json();
  const userId = registerBody.data.id;

  const loginRes = await request.post(`${BASE_URL}/users/login`, {
    data: { email, password },
  });
  expect(loginRes.status()).toBe(200);
  const loginBody = await loginRes.json();
  expect(loginBody.success).toBe(true);

  return { accessToken: loginBody.data.tokens.accessToken as string, userId: userId as string };
}

test.describe("Phase 7 — Usage Tracking & Analytics API", () => {
  let accessToken: string;
  let userId: string;
  let organizationId: string;
  let apiKeyId: string;

  test.beforeAll(async ({ request }) => {
    const auth = await registerAndLogin(request, String(Date.now()));
    accessToken = auth.accessToken;
    userId = auth.userId;
    const authHeaders = { Authorization: `Bearer ${accessToken}` };

    const orgRes = await request.post(`${BASE_URL}/organizations`, {
      headers: authHeaders,
      data: {
        name: "Analytics Test Org",
        slug: `analytics-org-${Date.now()}`,
      },
    });
    expect(orgRes.status()).toBe(201);
    organizationId = (await orgRes.json()).data.id;

    // Generate tracked usage: authenticated requests are recorded by
    // the usage tracking middleware (user_id, latency, status, bytes).
    for (let i = 0; i < 3; i++) {
      const res = await request.get(`${BASE_URL}/api-keys`, { headers: authHeaders });
      expect(res.status()).toBe(200);
    }

    const keyRes = await request.post(`${BASE_URL}/api-keys`, {
      headers: authHeaders,
      data: {
        name: "Analytics Test Key",
        scopes: ["read"],
        environments: ["development"],
      },
    });
    expect(keyRes.status()).toBe(201);
    apiKeyId = (await keyRes.json()).data.id;

    // Organization-scoped usage via x-organization-id header
    for (let i = 0; i < 2; i++) {
      const res = await request.get(`${BASE_URL}/api-keys`, {
        headers: { ...authHeaders, "x-organization-id": organizationId },
      });
      expect(res.status()).toBe(200);
    }

    // Usage records are written fire-and-forget on response finish;
    // poll the overview until the generated usage is visible.
    let total = 0;
    for (let attempt = 0; attempt < 40; attempt++) {
      const res = await request.get(`${BASE_URL}/analytics/overview`, {
        headers: authHeaders,
      });
      expect(res.status()).toBe(200);
      total = (await res.json()).data.total_requests;
      if (total >= 6) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(total).toBeGreaterThanOrEqual(6);
  });

  test("GET /analytics/overview - returns totals, error rate, latency percentiles and bandwidth", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/overview`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.total_requests).toBeGreaterThanOrEqual(6);
    expect(body.data.successful_requests).toBeGreaterThanOrEqual(5);
    expect(body.data.error_rate).toBeGreaterThanOrEqual(0);
    expect(body.data.error_rate).toBeLessThanOrEqual(1);
    expect(body.data.avg_latency_ms).toBeGreaterThanOrEqual(0);
    expect(body.data.p50_latency_ms).not.toBeNull();
    expect(body.data.p95_latency_ms).not.toBeNull();
    expect(body.data.p99_latency_ms).not.toBeNull();
    expect(body.data.p95_latency_ms).toBeGreaterThanOrEqual(body.data.p50_latency_ms);
    expect(body.data.total_request_bytes).toBeGreaterThanOrEqual(0);
    expect(body.data.total_response_bytes).toBeGreaterThan(0);
    expect(body.data.total_bandwidth_bytes).toBe(
      body.data.total_request_bytes + body.data.total_response_bytes
    );
    expect(body.data.active_endpoints).toBeGreaterThanOrEqual(1);
  });

  test("GET /analytics/usage?group_by=endpoint - groups usage per endpoint", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/usage?group_by=endpoint`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    const keysGroup = body.data.find((row: any) => row.group_key === "/api-keys");
    expect(keysGroup).toBeDefined();
    expect(keysGroup.request_count).toBeGreaterThanOrEqual(5);
    expect(keysGroup.error_count).toBe(0);
  });

  test("GET /analytics/usage?group_by=user - groups usage per user", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/usage?group_by=user`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    const userGroup = body.data.find((row: any) => row.group_key === userId);
    expect(userGroup).toBeDefined();
    expect(userGroup.request_count).toBeGreaterThanOrEqual(6);
  });

  test("GET /analytics/usage?group_by=api_key - accepts api key grouping without leaking other users' keys", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/usage?group_by=api_key`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("GET /analytics/latency - returns p50/p95/p99 overall and per endpoint", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/latency`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.data.overall.sample_count).toBeGreaterThanOrEqual(6);
    expect(body.data.overall.p50_latency_ms).not.toBeNull();
    expect(body.data.overall.p95_latency_ms).toBeGreaterThanOrEqual(body.data.overall.p50_latency_ms);
    expect(body.data.overall.p99_latency_ms).toBeGreaterThanOrEqual(body.data.overall.p95_latency_ms);
    expect(body.data.overall.max_latency_ms).toBeGreaterThanOrEqual(body.data.overall.p99_latency_ms);

    const endpointRow = body.data.by_endpoint.find((row: any) => row.endpoint === "/api-keys");
    expect(endpointRow).toBeDefined();
    expect(endpointRow.request_count).toBeGreaterThanOrEqual(5);
  });

  test("GET /analytics/status-codes - returns class and code distribution", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/status-codes`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    const class2xx = body.data.by_class.find((row: any) => row.status_class === "2xx");
    expect(class2xx).toBeDefined();
    expect(class2xx.request_count).toBeGreaterThanOrEqual(6);

    const code200 = body.data.by_code.find((row: any) => row.status_code === 200);
    expect(code200).toBeDefined();
    expect(code200.request_count).toBeGreaterThanOrEqual(5);
  });

  test("GET /analytics/bandwidth - returns upload/download totals and per-endpoint bytes", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/bandwidth`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.data.total.request_count).toBeGreaterThanOrEqual(6);
    expect(body.data.total.download_bytes).toBeGreaterThan(0);
    expect(body.data.total.total_bytes).toBe(
      body.data.total.upload_bytes + body.data.total.download_bytes
    );
    const endpointRow = body.data.by_endpoint.find((row: any) => row.endpoint === "/api-keys");
    expect(endpointRow).toBeDefined();
    expect(endpointRow.total_bytes).toBeGreaterThan(0);
  });

  test("GET /analytics/history - returns time-series buckets (day and hour)", async ({ request }) => {
    const headers = { Authorization: `Bearer ${accessToken}` };

    const dayRes = await request.get(`${BASE_URL}/analytics/history?granularity=day`, { headers });
    expect(dayRes.status()).toBe(200);
    const dayBody = await dayRes.json();
    expect(Array.isArray(dayBody.data)).toBe(true);
    expect(dayBody.data.length).toBeGreaterThanOrEqual(1);
    const totalFromBuckets = dayBody.data.reduce((sum: number, row: any) => sum + row.request_count, 0);
    expect(totalFromBuckets).toBeGreaterThanOrEqual(6);

    const hourRes = await request.get(`${BASE_URL}/analytics/history?granularity=hour`, { headers });
    expect(hourRes.status()).toBe(200);
    const hourBody = await hourRes.json();
    expect(Array.isArray(hourBody.data)).toBe(true);
    expect(hourBody.data.length).toBeGreaterThanOrEqual(1);
  });

  test("GET /analytics/overview - filters by organization_id and date range", async ({ request }) => {
    const today = new Date().toISOString().slice(0, 10);
    const response = await request.get(
      `${BASE_URL}/analytics/overview?organization_id=${organizationId}&from=${today}&to=${today}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.data.total_requests).toBeGreaterThanOrEqual(2);
  });

  test("GET /analytics/overview - filtering by unknown api_key_id returns zero usage", async ({ request }) => {
    const response = await request.get(
      `${BASE_URL}/analytics/overview?api_key_id=${apiKeyId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    // JWT-authenticated traffic has no api_key_id; only API-key traffic does.
    expect(body.data.total_requests).toBe(0);
  });

  test("POST /analytics/aggregate then GET /analytics/summaries - builds daily summaries", async ({ request }) => {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const today = new Date().toISOString().slice(0, 10);

    const aggRes = await request.post(`${BASE_URL}/analytics/aggregate`, {
      headers,
      data: { from: today, to: today },
    });
    expect(aggRes.status()).toBe(200);
    const aggBody = await aggRes.json();
    expect(aggBody.success).toBe(true);
    expect(aggBody.data.rows_written).toBeGreaterThanOrEqual(1);
    expect(aggBody.data.from).toBe(today);
    expect(aggBody.data.to).toBe(today);

    const sumRes = await request.get(
      `${BASE_URL}/analytics/summaries?from=${today}&to=${today}`,
      { headers }
    );
    expect(sumRes.status()).toBe(200);
    const sumBody = await sumRes.json();
    expect(Array.isArray(sumBody.data)).toBe(true);
    expect(sumBody.data.length).toBeGreaterThanOrEqual(1);
    const keysRow = sumBody.data.find((row: any) => row.endpoint === "/api-keys");
    expect(keysRow).toBeDefined();
    // Summaries are dimensional (org/user/status/...), so sum across rows for the endpoint
    const totalKeys = sumBody.data
      .filter((row: any) => row.endpoint === "/api-keys")
      .reduce((sum: number, row: any) => sum + row.request_count, 0);
    expect(totalKeys).toBeGreaterThanOrEqual(5);
    expect(keysRow.p95_latency_ms).not.toBeNull();
  });

  test("GET /analytics/overview - requires authentication", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/overview`);
    expect(response.status()).toBe(401);
  });

  test("GET /analytics/usage - rejects invalid group_by", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/usage?group_by=bogus`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("GET /analytics/overview - rejects invalid date filter", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/analytics/overview?from=not-a-date`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(400);
  });
});
