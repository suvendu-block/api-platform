import { test, expect } from "@playwright/test";
import crypto from "crypto";

const BASE_URL = "http://localhost:5000";
const BILLING_SECRET = process.env.BILLING_WEBHOOK_SECRET ?? "whsec_dev_only_change_me";

async function registerAndLogin(request: any, suffix: string) {
  const email = `billinguser${suffix}@example.com`;
  const password = "password123";

  const registerRes = await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Billing Test User", email, password },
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

function billingHeaders(rawBody: string, secret = BILLING_SECRET) {
  const signature = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return {
    "content-type": "application/json",
    "x-billing-signature": signature,
  };
}

test.describe("Phase 10 — Billing & Subscriptions", () => {
  let accessToken: string;
  let organizationId: string;
  let otherToken: string;
  let subscriptionId: string;
  let invoiceId: string;

  test.beforeAll(async ({ request }) => {
    const auth = await registerAndLogin(request, String(Date.now()));
    accessToken = auth.accessToken;

    const other = await registerAndLogin(request, `${Date.now()}d`);
    otherToken = other.accessToken;

    const orgRes = await request.post(`${BASE_URL}/organizations`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "Billing Test Org", slug: `billing-org-${Date.now()}` },
    });
    expect(orgRes.status()).toBe(201);
    organizationId = (await orgRes.json()).data.id;
  });

  test("GET /billing/plans - seeded free/pro/team tiers", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/billing/plans`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const plans = (await response.json()).data;
    const byCode = Object.fromEntries(plans.map((p: any) => [p.code, p]));
    expect(byCode.free.price_cents_monthly).toBe(0);
    expect(byCode.free.monthly_quota_requests).toBe(10000);
    expect(byCode.pro.price_cents_monthly).toBe(2900);
    expect(byCode.pro.monthly_quota_requests).toBe(1000000);
    expect(byCode.team.price_cents_monthly).toBe(9900);
    expect(byCode.team.monthly_quota_requests).toBe(10000000);
  });

  test("billing routes require authentication", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/billing/plans`);
    expect(response.status()).toBe(401);
  });

  test("POST /billing/subscriptions - subscribes organization to a plan", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/billing/subscriptions`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { organization_id: organizationId, plan_code: "pro" },
    });
    expect(response.status()).toBe(201);
    const subscription = (await response.json()).data;
    expect(subscription.plan_code).toBe("pro");
    expect(subscription.price_cents_monthly).toBe(2900);
    expect(subscription.status).toBe("active");
    expect(subscription.organization_id).toBe(organizationId);
    subscriptionId = subscription.id;
  });

  test("re-subscribing upserts the single organization subscription (plan change)", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/billing/subscriptions`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { organization_id: organizationId, plan_code: "free" },
    });
    expect(response.status()).toBe(201);
    const subscription = (await response.json()).data;
    expect(subscription.id).toBe(subscriptionId);
    expect(subscription.plan_code).toBe("free");
  });

  test("GET subscription by organization + tenant isolation + unknown plan", async ({ request }) => {
    const response = await request.get(
      `${BASE_URL}/billing/subscriptions/organization/${organizationId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status()).toBe(200);
    expect((await response.json()).data.id).toBe(subscriptionId);

    const otherResponse = await request.get(
      `${BASE_URL}/billing/subscriptions/organization/${organizationId}`,
      { headers: { Authorization: `Bearer ${otherToken}` } }
    );
    expect(otherResponse.status()).toBe(403);

    const badPlan = await request.post(`${BASE_URL}/billing/subscriptions`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { organization_id: organizationId, plan_code: "enterprise-plus" },
    });
    expect(badPlan.status()).toBe(404);
  });

  test("quota guard passes under quota with organization header", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/apis/published`, {
      headers: { "x-organization-id": organizationId },
    });
    expect(response.status()).not.toBe(429);
    expect([200, 401]).toContain(response.status());
  });

  test("invoice generation counts usage and applies plan pricing", async ({ request }) => {
    // Generate org-attributed usage inside the subscription period.
    for (let i = 0; i < 3; i++) {
      const usageRes = await request.get(`${BASE_URL}/api-keys`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "x-organization-id": organizationId,
        },
      });
      expect(usageRes.status()).toBe(200);
    }

    // Usage writes are fire-and-forget; regenerate (idempotent upsert)
    // until the counted usage is visible.
    let invoice: any = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const generateRes = await request.post(`${BASE_URL}/billing/invoices/generate`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: { subscription_id: subscriptionId },
      });
      expect(generateRes.status()).toBe(201);
      invoice = (await generateRes.json()).data;
      if (invoice.requests_used >= 3) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    expect(invoice).toBeTruthy();
    invoiceId = invoice.id;
    expect(invoice.subscription_id).toBe(subscriptionId);
    expect(invoice.organization_id).toBe(organizationId);
    expect(invoice.requests_used).toBeGreaterThanOrEqual(3);
    expect(invoice.quota_requests).toBe(10000);
    expect(invoice.overage_requests).toBe(0);
    // Free plan: price 0 + no overage.
    expect(invoice.amount_cents).toBe(0);
    expect(invoice.provider).toBe("mock");
    expect(invoice.status).toBe("open");
  });

  test("invoice generation is idempotent per period", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/billing/invoices/generate`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { subscription_id: subscriptionId },
    });
    expect(response.status()).toBe(201);
    expect((await response.json()).data.id).toBe(invoiceId);
  });

  test("POST /billing/invoices/:id/pay - pays via mock provider (idempotent)", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/billing/invoices/${invoiceId}/pay`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {},
    });
    expect(response.status()).toBe(200);
    const invoice = (await response.json()).data;
    expect(invoice.status).toBe("paid");
    expect(invoice.paid_at).not.toBeNull();

    const again = await request.post(`${BASE_URL}/billing/invoices/${invoiceId}/pay`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {},
    });
    expect(again.status()).toBe(200);
    expect((await again.json()).data.status).toBe("paid");
  });

  test("payment webhook: HMAC verified, marks invoice paid, duplicates ignored", async ({ request }) => {
    // Second invoice for a past billing window.
    const periodStart = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const periodEnd = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    const generateRes = await request.post(`${BASE_URL}/billing/invoices/generate`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        subscription_id: subscriptionId,
        period_start: periodStart,
        period_end: periodEnd,
      },
    });
    expect(generateRes.status()).toBe(201);
    const webhookInvoiceId = (await generateRes.json()).data.id;
    expect(webhookInvoiceId).not.toBe(invoiceId);

    // Bad signature is rejected.
    const badBody = JSON.stringify({
      id: `evt_bad_${Date.now()}`,
      type: "invoice.paid",
      data: { invoice_id: webhookInvoiceId },
    });
    const badRes = await request.post(`${BASE_URL}/billing/webhook`, {
      headers: billingHeaders(badBody, "whsec_wrong_secret"),
      data: badBody,
    });
    expect(badRes.status()).toBe(401);

    // Valid signature processes the payment.
    const rawBody = JSON.stringify({
      id: `evt_${Date.now()}`,
      type: "invoice.paid",
      data: { invoice_id: webhookInvoiceId },
    });
    const okRes = await request.post(`${BASE_URL}/billing/webhook`, {
      headers: billingHeaders(rawBody),
      data: rawBody,
    });
    expect(okRes.status()).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.data.duplicate).toBe(false);
    expect(okBody.data.processed).toBe(true);

    // Re-delivery of the same provider event is a no-op duplicate.
    const dupRes = await request.post(`${BASE_URL}/billing/webhook`, {
      headers: billingHeaders(rawBody),
      data: rawBody,
    });
    expect(dupRes.status()).toBe(200);
    expect((await dupRes.json()).data.duplicate).toBe(true);

    // Invoice now shows as paid.
    const listRes = await request.get(
      `${BASE_URL}/billing/invoices/organization/${organizationId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    expect(listRes.status()).toBe(200);
    const invoices = (await listRes.json()).data;
    const paid = invoices.find((i: any) => i.id === webhookInvoiceId);
    expect(paid.status).toBe("paid");
  });

  test("cancel subscription at period end", async ({ request }) => {
    const response = await request.post(
      `${BASE_URL}/billing/subscriptions/${subscriptionId}/cancel`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: { at_period_end: true },
      }
    );
    expect(response.status()).toBe(200);
    const subscription = (await response.json()).data;
    expect(subscription.cancel_at_period_end).toBe(true);
  });
});
