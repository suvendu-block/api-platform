# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: analytics.test.ts >> Phase 7 — Usage Tracking & Analytics API >> POST /analytics/aggregate then GET /analytics/summaries - builds daily summaries
- Location: test\analytics.test.ts:245:3

# Error details

```
Error: expect(received).toBeGreaterThanOrEqual(expected)

Expected: >= 5
Received:    3
```

# Test source

```ts
  170 |   test("GET /analytics/status-codes - returns class and code distribution", async ({ request }) => {
  171 |     const response = await request.get(`${BASE_URL}/analytics/status-codes`, {
  172 |       headers: { Authorization: `Bearer ${accessToken}` },
  173 |     });
  174 | 
  175 |     expect(response.status()).toBe(200);
  176 |     const body = await response.json();
  177 |     const class2xx = body.data.by_class.find((row: any) => row.status_class === "2xx");
  178 |     expect(class2xx).toBeDefined();
  179 |     expect(class2xx.request_count).toBeGreaterThanOrEqual(6);
  180 | 
  181 |     const code200 = body.data.by_code.find((row: any) => row.status_code === 200);
  182 |     expect(code200).toBeDefined();
  183 |     expect(code200.request_count).toBeGreaterThanOrEqual(5);
  184 |   });
  185 | 
  186 |   test("GET /analytics/bandwidth - returns upload/download totals and per-endpoint bytes", async ({ request }) => {
  187 |     const response = await request.get(`${BASE_URL}/analytics/bandwidth`, {
  188 |       headers: { Authorization: `Bearer ${accessToken}` },
  189 |     });
  190 | 
  191 |     expect(response.status()).toBe(200);
  192 |     const body = await response.json();
  193 |     expect(body.data.total.request_count).toBeGreaterThanOrEqual(6);
  194 |     expect(body.data.total.download_bytes).toBeGreaterThan(0);
  195 |     expect(body.data.total.total_bytes).toBe(
  196 |       body.data.total.upload_bytes + body.data.total.download_bytes
  197 |     );
  198 |     const endpointRow = body.data.by_endpoint.find((row: any) => row.endpoint === "/api-keys");
  199 |     expect(endpointRow).toBeDefined();
  200 |     expect(endpointRow.total_bytes).toBeGreaterThan(0);
  201 |   });
  202 | 
  203 |   test("GET /analytics/history - returns time-series buckets (day and hour)", async ({ request }) => {
  204 |     const headers = { Authorization: `Bearer ${accessToken}` };
  205 | 
  206 |     const dayRes = await request.get(`${BASE_URL}/analytics/history?granularity=day`, { headers });
  207 |     expect(dayRes.status()).toBe(200);
  208 |     const dayBody = await dayRes.json();
  209 |     expect(Array.isArray(dayBody.data)).toBe(true);
  210 |     expect(dayBody.data.length).toBeGreaterThanOrEqual(1);
  211 |     const totalFromBuckets = dayBody.data.reduce((sum: number, row: any) => sum + row.request_count, 0);
  212 |     expect(totalFromBuckets).toBeGreaterThanOrEqual(6);
  213 | 
  214 |     const hourRes = await request.get(`${BASE_URL}/analytics/history?granularity=hour`, { headers });
  215 |     expect(hourRes.status()).toBe(200);
  216 |     const hourBody = await hourRes.json();
  217 |     expect(Array.isArray(hourBody.data)).toBe(true);
  218 |     expect(hourBody.data.length).toBeGreaterThanOrEqual(1);
  219 |   });
  220 | 
  221 |   test("GET /analytics/overview - filters by organization_id and date range", async ({ request }) => {
  222 |     const today = new Date().toISOString().slice(0, 10);
  223 |     const response = await request.get(
  224 |       `${BASE_URL}/analytics/overview?organization_id=${organizationId}&from=${today}&to=${today}`,
  225 |       { headers: { Authorization: `Bearer ${accessToken}` } }
  226 |     );
  227 | 
  228 |     expect(response.status()).toBe(200);
  229 |     const body = await response.json();
  230 |     expect(body.data.total_requests).toBeGreaterThanOrEqual(2);
  231 |   });
  232 | 
  233 |   test("GET /analytics/overview - filtering by unknown api_key_id returns zero usage", async ({ request }) => {
  234 |     const response = await request.get(
  235 |       `${BASE_URL}/analytics/overview?api_key_id=${apiKeyId}`,
  236 |       { headers: { Authorization: `Bearer ${accessToken}` } }
  237 |     );
  238 | 
  239 |     expect(response.status()).toBe(200);
  240 |     const body = await response.json();
  241 |     // JWT-authenticated traffic has no api_key_id; only API-key traffic does.
  242 |     expect(body.data.total_requests).toBe(0);
  243 |   });
  244 | 
  245 |   test("POST /analytics/aggregate then GET /analytics/summaries - builds daily summaries", async ({ request }) => {
  246 |     const headers = { Authorization: `Bearer ${accessToken}` };
  247 |     const today = new Date().toISOString().slice(0, 10);
  248 | 
  249 |     const aggRes = await request.post(`${BASE_URL}/analytics/aggregate`, {
  250 |       headers,
  251 |       data: { from: today, to: today },
  252 |     });
  253 |     expect(aggRes.status()).toBe(200);
  254 |     const aggBody = await aggRes.json();
  255 |     expect(aggBody.success).toBe(true);
  256 |     expect(aggBody.data.rows_written).toBeGreaterThanOrEqual(1);
  257 |     expect(aggBody.data.from).toBe(today);
  258 |     expect(aggBody.data.to).toBe(today);
  259 | 
  260 |     const sumRes = await request.get(
  261 |       `${BASE_URL}/analytics/summaries?from=${today}&to=${today}`,
  262 |       { headers }
  263 |     );
  264 |     expect(sumRes.status()).toBe(200);
  265 |     const sumBody = await sumRes.json();
  266 |     expect(Array.isArray(sumBody.data)).toBe(true);
  267 |     expect(sumBody.data.length).toBeGreaterThanOrEqual(1);
  268 |     const keysRow = sumBody.data.find((row: any) => row.endpoint === "/api-keys");
  269 |     expect(keysRow).toBeDefined();
> 270 |     expect(keysRow.request_count).toBeGreaterThanOrEqual(5);
      |                                   ^ Error: expect(received).toBeGreaterThanOrEqual(expected)
  271 |     expect(keysRow.p95_latency_ms).not.toBeNull();
  272 |   });
  273 | 
  274 |   test("GET /analytics/overview - requires authentication", async ({ request }) => {
  275 |     const response = await request.get(`${BASE_URL}/analytics/overview`);
  276 |     expect(response.status()).toBe(401);
  277 |   });
  278 | 
  279 |   test("GET /analytics/usage - rejects invalid group_by", async ({ request }) => {
  280 |     const response = await request.get(`${BASE_URL}/analytics/usage?group_by=bogus`, {
  281 |       headers: { Authorization: `Bearer ${accessToken}` },
  282 |     });
  283 |     expect(response.status()).toBe(400);
  284 |     const body = await response.json();
  285 |     expect(body.success).toBe(false);
  286 |   });
  287 | 
  288 |   test("GET /analytics/overview - rejects invalid date filter", async ({ request }) => {
  289 |     const response = await request.get(`${BASE_URL}/analytics/overview?from=not-a-date`, {
  290 |       headers: { Authorization: `Bearer ${accessToken}` },
  291 |     });
  292 |     expect(response.status()).toBe(400);
  293 |   });
  294 | });
  295 | 
```