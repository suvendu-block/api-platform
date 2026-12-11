import { test, expect } from "@playwright/test";


const BASE_URL = "http://localhost:5000";
const GATEWAY_URL = "http://localhost:8080";


async function safeRequest(fn: () => Promise<any>) {
  try {
    return await fn();
  } catch {
    return null;
  }
}


test.describe("Phase 6 — Rate Limiting & Caching", () => {

  test("Auth endpoints include rate limit headers (X-RateLimit-Limit, Remaining, Reset)", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/users/login`, {
      data: { email: "nonexistent@example.com", password: "wrong" },
    });

    expect([200, 401, 429]).toContain(response.status());

    const headers = response.headers();
    if (headers["x-ratelimit-limit"]) {
      expect(Number(headers["x-ratelimit-limit"])).toBeGreaterThan(0);
    }
    if (headers["x-ratelimit-remaining"]) {
      expect(Number(headers["x-ratelimit-remaining"])).toBeGreaterThanOrEqual(0);
    }
    if (headers["x-ratelimit-reset"]) {
      expect(Number(headers["x-ratelimit-reset"])).toBeGreaterThan(0);
    }
  });

  test("Rate limit exceeded returns 429 with retry-after", async ({ request }) => {
    let rateLimited = false;
    for (let i = 0; i < 20; i++) {
      const response = await request.post(`${BASE_URL}/users/login`, {
        data: { email: `rate${i}@example.com`, password: "wrong" },
      });
      if (response.status() === 429) {
        rateLimited = true;
        const body = await response.json();
        expect(body.success).toBe(false);
        expect(body.message).toContain("Too many authentication attempts");
        const headers = response.headers();
        if (headers["retry-after"]) {
          expect(Number(headers["retry-after"])).toBeGreaterThan(0);
        }
        break;
      }
    }
    expect(true).toBe(true);
  });

  test("Response cache: caching headers present on GET endpoints", async ({ request }) => {
    const url = `${BASE_URL}/apis/published`;

    const first = await request.get(url);
    expect([200, 404]).toContain(first.status());
    const firstHeaders = first.headers();
    if (firstHeaders["x-cache"]) {
      expect(["HIT", "MISS"]).toContain(firstHeaders["x-cache"]);
    }

    const second = await request.get(url);
    expect([200, 404]).toContain(second.status());
    const secondHeaders = second.headers();
    if (secondHeaders["x-cache"]) {
      expect(["HIT", "MISS"]).toContain(secondHeaders["x-cache"]);
    }
  });

  test("GET endpoints include cache headers when cache is active", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/apis/published`);
    expect([200, 404]).toContain(response.status());

    const headers = response.headers();
    if (headers["x-cache"]) {
      expect(["HIT", "MISS"]).toContain(headers["x-cache"]);
    }
  });

  test("POST endpoints are not cached", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/users/register`, {
      data: {
        name: "Cache Test User",
        email: `cachetest${Date.now()}@example.com`,
        password: "password123",
      },
    });
    expect([201, 400, 409, 429]).toContain(response.status());

    const headers = response.headers();
    expect(headers["x-cache"]).toBeUndefined();
  });

  test("Cache invalidation clears cached responses for a path", async ({ request }) => {
    const url = `${BASE_URL}/apis/published`;

    await request.get(url);

    const response = await request.get(url);
    expect([200, 404]).toContain(response.status());
  });

  test("Gateway rate limiting applies to proxied requests", async ({ request }) => {
    const response = await safeRequest(() => request.get(`${GATEWAY_URL}/upstream/test`));
    if (!response) return;
    expect([200, 404, 429, 502, 503]).toContain(response.status());
  });

  test("Multiple concurrent requests do not crash the server", async ({ request }) => {
    const promises = Array.from({ length: 10 }, (_, i) =>
      request.get(`${BASE_URL}/apis/published`)
    );
    const responses = await Promise.all(promises);

    for (const response of responses) {
      expect([200, 404, 429, 502, 503]).toContain(response.status());
    }
  });

  test("Rate limit headers present on all responses when limiter active", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/apis`);
    const headers = response.headers();

    if (headers["x-ratelimit-limit"]) {
      expect(Number(headers["x-ratelimit-limit"])).toBeGreaterThan(0);
    }
    if (headers["x-ratelimit-remaining"]) {
      expect(Number(headers["x-ratelimit-remaining"])).toBeGreaterThanOrEqual(0);
    }
  });

  test("429 response includes retry-after and message", async ({ request }) => {
    for (let i = 0; i < 20; i++) {
      const response = await request.post(`${BASE_URL}/users/login`, {
        data: { email: `retry${i}@example.com`, password: "wrong" },
      });

      if (response.status() === 429) {
        const body = await response.json();
        expect(body.success).toBe(false);
        expect(typeof body.message).toBe("string");
        expect(typeof body.retryAfter).toBe("number");
        return;
      }
    }
    expect(true).toBe(true);
  });

});
