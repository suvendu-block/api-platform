import { test, expect } from "@playwright/test";
import crypto from "crypto";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `eventsuser${suffix}@example.com`;
  const password = "password123";

  const registerRes = await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Events Test User", email, password },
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

test.describe("Phase 8 — Event-Driven Architecture (Outbox)", () => {
  let accessToken: string;
  let userId: string;
  let organizationId: string;
  let otherToken: string;
  let otherUserId: string;
  let publishedEventId: string;

  test.beforeAll(async ({ request }) => {
    const auth = await registerAndLogin(request, String(Date.now()));
    accessToken = auth.accessToken;
    userId = auth.userId;

    const other = await registerAndLogin(request, `${Date.now()}b`);
    otherToken = other.accessToken;
    otherUserId = other.userId;

    const orgRes = await request.post(`${BASE_URL}/organizations`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "Events Test Org", slug: `events-org-${Date.now()}` },
    });
    expect(orgRes.status()).toBe(201);
    organizationId = (await orgRes.json()).data.id;
  });

  test("POST /events - publishes an event to the outbox", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "order.created",
        organization_id: organizationId,
        payload: { order_id: "ord-1", total_cents: 1500 },
        event_key: `test-order-created-${Date.now()}`,
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("pending");
    expect(body.data.type).toBe("order.created");
    expect(body.data.user_id).toBe(userId);
    expect(body.data.organization_id).toBe(organizationId);
    publishedEventId = body.data.id;
  });

  test("POST /events - duplicate event_key is idempotent (same event returned)", async ({ request }) => {
    const first = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "order.created",
        payload: { order_id: "ord-dup" },
        event_key: "test-order-duplicate-key",
      },
    });
    expect(first.status()).toBe(201);
    const firstId = (await first.json()).data.id;

    const second = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "order.created",
        payload: { order_id: "ord-dup" },
        event_key: "test-order-duplicate-key",
      },
    });
    expect(second.status()).toBe(201);
    const secondId = (await second.json()).data.id;
    expect(secondId).toBe(firstId);
  });

  test("POST /events/process - drains pending events through consumers", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/events/process`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { limit: 50 },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.processed).toBeGreaterThanOrEqual(1);

    const eventRes = await request.get(`${BASE_URL}/events/${publishedEventId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(eventRes.status()).toBe(200);
    const event = (await eventRes.json()).data;
    expect(event.status).toBe("processed");
    expect(event.processed_at).not.toBeNull();
  });

  test("processing is idempotent per consumer (re-processing does not duplicate)", async ({ request }) => {
    // A notification event creates exactly one notification, even if the
    // processing endpoint is called repeatedly.
    const title = `Outbox notification ${Date.now()}`;
    const publishRes = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "notification.created",
        payload: { title, message: "Created via outbox" },
        event_key: `notif-event-${title}`,
      },
    });
    expect(publishRes.status()).toBe(201);
    const eventId = (await publishRes.json()).data.id;

    for (let i = 0; i < 2; i++) {
      const processRes = await request.post(`${BASE_URL}/events/process`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: { limit: 50 },
      });
      expect(processRes.status()).toBe(200);
    }

    const eventRes = await request.get(`${BASE_URL}/events/${eventId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect((await eventRes.json()).data.status).toBe("processed");

    const notificationsRes = await request.get(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(notificationsRes.status()).toBe(200);
    const notifications = (await notificationsRes.json()).data;
    const matches = notifications.filter((n: any) => n.title === title);
    expect(matches.length).toBe(1);
  });

  test("exhausted events become dead letters and can be requeued", async ({ request }) => {
    const publishRes = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "notification.created",
        payload: {
          notification: { title: "Will fail", message: "Bad target user" },
          notify_user_id: crypto.randomUUID(),
        },
        event_key: `dlq-event-${Date.now()}`,
      },
    });
    expect(publishRes.status()).toBe(201);
    const eventId = (await publishRes.json()).data.id;

    // Drive the event through max_attempts (3) processing rounds.
    let status = "pending";
    for (let round = 0; round < 4 && status !== "dead_letter"; round++) {
      await request.post(`${BASE_URL}/events/process`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: { limit: 50 },
      });
      const eventRes = await request.get(`${BASE_URL}/events/${eventId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      status = (await eventRes.json()).data.status;
    }
    expect(status).toBe("dead_letter");

    const retryRes = await request.post(`${BASE_URL}/events/${eventId}/retry`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(retryRes.status()).toBe(200);
    const retried = (await retryRes.json()).data;
    expect(retried.status).toBe("pending");
    expect(retried.attempts).toBe(0);
  });

  test("GET /events/stats - returns per-status counts for the caller scope", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/events/stats`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.data.total).toBeGreaterThanOrEqual(1);
    expect(body.data.by_status.processed).toBeGreaterThanOrEqual(1);
  });

  test("GET /events/scheduled-jobs - records scheduled processing runs", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/events/scheduled-jobs`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const runs = (await response.json()).data;
    expect(Array.isArray(runs)).toBe(true);
    const processingRuns = runs.filter((r: any) => r.job_name === "event_processing");
    expect(processingRuns.length).toBeGreaterThanOrEqual(1);
    expect(processingRuns[0].status).toBe("success");
  });

  test("tenant isolation: another user cannot fetch the event", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/events/${publishedEventId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(response.status()).toBe(404);
    expect(otherUserId).not.toBe(userId);
  });

  test("POST /events - rejects unauthenticated and invalid payloads", async ({ request }) => {
    const unauthenticated = await request.post(`${BASE_URL}/events`, {
      data: { type: "order.created" },
    });
    expect(unauthenticated.status()).toBe(401);

    const invalid = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { payload: { order_id: 1 } },
    });
    expect(invalid.status()).toBe(400);
  });
});
