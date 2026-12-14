import { test, expect } from "@playwright/test";
import crypto from "crypto";
import http from "http";
import type { AddressInfo } from "net";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `webhookuser${suffix}@example.com`;
  const password = "password123";

  const registerRes = await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Webhook Test User", email, password },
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

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries
    .map(([key, val]) => `${JSON.stringify(key)}:${canonicalStringify(val)}`)
    .join(",")}}`;
}

interface CapturedDelivery {
  headers: http.IncomingHttpHeaders;
  body: string;
}

test.describe("Phase 9 — Webhooks & Notifications", () => {
  let accessToken: string;
  let userId: string;
  let otherToken: string;
  let webhookId: string;
  let signingSecret: string;
  let failingWebhookId: string;
  let receiver: http.Server;
  let okUrl: string;
  let failUrl: string;
  const captured: CapturedDelivery[] = [];

  test.beforeAll(async ({ request }) => {
    const auth = await registerAndLogin(request, String(Date.now()));
    accessToken = auth.accessToken;
    userId = auth.userId;

    const other = await registerAndLogin(request, `${Date.now()}c`);
    otherToken = other.accessToken;

    receiver = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk as Buffer));
      req.on("end", () => {
        captured.push({
          headers: req.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
        if (req.url?.startsWith("/fail")) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "receiver down" }));
        } else {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ received: true }));
        }
      });
    });
    await new Promise<void>((resolve) => receiver.listen(0, "127.0.0.1", resolve));
    const port = (receiver.address() as AddressInfo).port;
    okUrl = `http://127.0.0.1:${port}/hook`;
    failUrl = `http://127.0.0.1:${port}/fail`;
  });

  test.afterAll(async () => {
    if (receiver) {
      await new Promise<void>((resolve) => receiver.close(() => resolve()));
    }
  });

  test("POST /webhooks - creates webhook and returns signing secret once", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/webhooks`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "Primary hook", url: okUrl, events: ["*"] },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    webhookId = body.data.id;
    signingSecret = body.data.signing_secret;
    expect(signingSecret).toMatch(/^[0-9a-f]{64}$/);
    expect(userId).toBe(body.data.user_id);
  });

  test("GET /webhooks - signing secret is never exposed in lists", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/webhooks`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain(signingSecret);
    expect(body.data.some((w: any) => w.id === webhookId)).toBe(true);
  });

  test("POST /webhooks/:id/test - delivers signed ping and verifies HMAC", async ({ request }) => {
    const before = captured.length;
    const response = await request.post(`${BASE_URL}/webhooks/${webhookId}/test`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const delivery = (await response.json()).data;
    expect(delivery.status).toBe("success");
    expect(delivery.status_code).toBe(200);
    expect(delivery.signature).toMatch(/^[0-9a-f]{64}$/);

    expect(captured.length).toBeGreaterThan(before);
    const received = captured[captured.length - 1]!;
    const receivedPayload = JSON.parse(received.body);
    const expectedSignature = crypto
      .createHmac("sha256", signingSecret)
      .update(canonicalStringify(receivedPayload))
      .digest("hex");
    expect(received.headers["x-webhook-signature"]).toBe(expectedSignature);
    expect(received.headers["x-webhook-signature"]).toBe(delivery.signature);
    expect(received.headers["x-webhook-event"]).toBe("webhook.test");
  });

  test("events dispatched to matching webhooks on processing", async ({ request }) => {
    const before = captured.length;
    const publishRes = await request.post(`${BASE_URL}/events`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: "order.created",
        payload: { order_id: `wh-${Date.now()}` },
        event_key: `wh-event-${Date.now()}`,
      },
    });
    expect(publishRes.status()).toBe(201);

    const processRes = await request.post(`${BASE_URL}/events/process`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { limit: 50 },
    });
    expect(processRes.status()).toBe(200);
    expect(captured.length).toBeGreaterThan(before);

    const deliveriesRes = await request.get(`${BASE_URL}/webhooks/${webhookId}/deliveries`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(deliveriesRes.status()).toBe(200);
    const deliveries = (await deliveriesRes.json()).data;
    expect(deliveries.some((d: any) => d.event_type === "order.created" && d.status === "success")).toBe(
      true
    );
  });

  test("failing receiver: retries recorded and owner notified by email channel", async ({ request }) => {
    const createRes = await request.post(`${BASE_URL}/webhooks`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "Failing hook", url: failUrl, events: ["payment.failed"] },
    });
    expect(createRes.status()).toBe(201);
    failingWebhookId = (await createRes.json()).data.id;

    const testRes = await request.post(`${BASE_URL}/webhooks/${failingWebhookId}/test`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(testRes.status()).toBe(200);
    const delivery = (await testRes.json()).data;
    expect(delivery.status).toBe("failed");
    expect(delivery.status_code).toBe(500);

    const deliveriesRes = await request.get(`${BASE_URL}/webhooks/${failingWebhookId}/deliveries`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const deliveries = (await deliveriesRes.json()).data;
    const failedAttempts = deliveries.filter((d: any) => d.status === "failed");
    expect(failedAttempts.length).toBeGreaterThanOrEqual(3);
    expect(failedAttempts.map((d: any) => d.attempt_number).sort()).toEqual([1, 2, 3]);

    // Owner was notified (email channel) after retries were exhausted.
    const notificationsRes = await request.get(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const notifications = (await notificationsRes.json()).data;
    const emailNotification = notifications.find(
      (n: any) => n.type === "webhook.delivery_failed" && n.channel === "email"
    );
    expect(emailNotification).toBeTruthy();
  });

  test("POST /webhooks/:id/deliveries/:deliveryId/retry - re-attempts a failed delivery", async ({ request }) => {
    const deliveriesRes = await request.get(`${BASE_URL}/webhooks/${failingWebhookId}/deliveries`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const deliveries = (await deliveriesRes.json()).data;
    const failed = deliveries.find((d: any) => d.status === "failed");
    expect(failed).toBeTruthy();

    const retryRes = await request.post(
      `${BASE_URL}/webhooks/${failingWebhookId}/deliveries/${failed.id}/retry`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    expect(retryRes.status()).toBe(200);
    const retried = (await retryRes.json()).data;
    expect(retried.status).toBe("failed");
    expect(retried.attempt_number).toBeGreaterThanOrEqual(1);
  });

  test("webhook CRUD + tenant isolation", async ({ request }) => {
    const otherGet = await request.get(`${BASE_URL}/webhooks/${webhookId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(otherGet.status()).toBe(403);

    const updateRes = await request.put(`${BASE_URL}/webhooks/${webhookId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "Primary hook renamed" },
    });
    expect(updateRes.status()).toBe(200);
    expect((await updateRes.json()).data.name).toBe("Primary hook renamed");

    const invalid = await request.post(`${BASE_URL}/webhooks`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { url: "not-a-url" },
    });
    expect(invalid.status()).toBe(400);

    const deleteRes = await request.delete(`${BASE_URL}/webhooks/${failingWebhookId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(deleteRes.status()).toBe(200);
  });

  test("notifications: create, list unread, mark read, mark all read", async ({ request }) => {
    const title = `Manual notification ${Date.now()}`;
    const createRes = await request.post(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { type: "general", title, message: "Hello from the test suite" },
    });
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()).data;
    expect(created.is_read).toBe(false);

    const unreadRes = await request.get(`${BASE_URL}/notifications?unread=true`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const unread = (await unreadRes.json()).data;
    expect(unread.some((n: any) => n.id === created.id)).toBe(true);

    const countRes = await request.get(`${BASE_URL}/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect((await countRes.json()).data.unread_count).toBeGreaterThanOrEqual(1);

    // Another user cannot mark this notification as read.
    const otherMark = await request.patch(
      `${BASE_URL}/notifications/${created.id}/read`,
      { headers: { Authorization: `Bearer ${otherToken}` } }
    );
    expect(otherMark.status()).toBe(404);

    const markRes = await request.patch(`${BASE_URL}/notifications/${created.id}/read`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(markRes.status()).toBe(200);
    expect((await markRes.json()).data.is_read).toBe(true);
    expect((await markRes.json()).data.read_at).not.toBeNull();

    // Note: body already consumed above via second json() call guard —
    // re-fetch to verify state instead of relying on consumed body.
    const listRes = await request.get(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const found = (await listRes.json()).data.find((n: any) => n.id === created.id);
    expect(found.is_read).toBe(true);

    const allRes = await request.patch(`${BASE_URL}/notifications/read-all`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(allRes.status()).toBe(200);
    expect((await allRes.json()).data.updated_count).toBeGreaterThanOrEqual(0);
  });

  test("webhooks/notifications require authentication", async ({ request }) => {
    const webhooksRes = await request.get(`${BASE_URL}/webhooks`);
    expect(webhooksRes.status()).toBe(401);
    const notificationsRes = await request.get(`${BASE_URL}/notifications`);
    expect(notificationsRes.status()).toBe(401);
  });
});
