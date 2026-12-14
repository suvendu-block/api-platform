import crypto from "crypto";
import * as billingRepository from "./billing.repository.ts";
import * as eventService from "../events/event.service.ts";
import * as notificationService from "../notifications/notification.service.ts";
import type {
  Invoice,
  SubscriptionPlan,
  SubscriptionWithPlan,
} from "./billing.model.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";
import { env } from "../../../../../packages/shared/src/config/env.ts";
import { logger } from "../../../../../packages/logger/src/logger.ts";


export function getBillingWebhookSecret(): string {
  return env.BILLING_WEBHOOK_SECRET ?? "whsec_dev_only_change_me";
}


export function verifyBillingSignature(rawBody: string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = crypto
    .createHmac("sha256", getBillingWebhookSecret())
    .update(rawBody)
    .digest("hex");
  const providedBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}


export async function assertOrganizationAccess(
  userId: string,
  organizationId: string
): Promise<void> {
  const exists = await billingRepository.organizationExists(organizationId);
  if (!exists) {
    throw new AppError("Organization not found", HTTP_STATUS.NOT_FOUND);
  }
  const allowed = await billingRepository.userHasOrgAccess(userId, organizationId);
  if (!allowed) {
    throw new AppError("Not authorized to access this organization", HTTP_STATUS.FORBIDDEN);
  }
}


export async function listPlans(): Promise<SubscriptionPlan[]> {
  return billingRepository.findPlans();
}


export async function subscribe(
  userId: string,
  organizationId: string,
  planCode: string
): Promise<SubscriptionWithPlan> {
  await assertOrganizationAccess(userId, organizationId);

  const plan = await billingRepository.findPlanByCode(planCode);
  if (!plan) {
    throw new AppError("Plan not found", HTTP_STATUS.NOT_FOUND);
  }

  const subscription = await billingRepository.upsertSubscription({
    organization_id: organizationId,
    user_id: userId,
    plan_id: plan.id,
  });

  await eventService.publishEvent({
    type: "billing.subscription_changed",
    aggregate_type: "subscription",
    aggregate_id: subscription.id,
    user_id: userId,
    organization_id: organizationId,
    payload: { plan_code: plan.code, status: subscription.status },
    event_key: `subscription:${subscription.id}:${plan.code}:${subscription.current_period_start.toISOString()}`,
  });

  return subscription;
}


export async function getSubscriptionForOrganization(
  userId: string,
  organizationId: string
): Promise<SubscriptionWithPlan | null> {
  await assertOrganizationAccess(userId, organizationId);
  return billingRepository.findSubscriptionByOrganization(organizationId);
}


export async function cancelSubscription(
  userId: string,
  subscriptionId: string,
  atPeriodEnd = true
): Promise<SubscriptionWithPlan> {
  const existing = await billingRepository.findSubscriptionById(subscriptionId);
  if (!existing) {
    throw new AppError("Subscription not found", HTTP_STATUS.NOT_FOUND);
  }
  await assertOrganizationAccess(userId, existing.organization_id);

  const subscription = await billingRepository.cancelSubscription(subscriptionId, atPeriodEnd);
  if (!subscription) {
    throw new AppError("Subscription not found", HTTP_STATUS.NOT_FOUND);
  }

  await eventService.publishEvent({
    type: "billing.subscription_cancelled",
    aggregate_type: "subscription",
    aggregate_id: subscription.id,
    user_id: userId,
    organization_id: subscription.organization_id,
    payload: { cancel_at_period_end: atPeriodEnd, status: subscription.status },
  });

  return subscription;
}


function overagePriceCentsPer1000(plan: SubscriptionPlan): number {
  const raw = plan.features?.overage_price_cents_per_1000;
  const value = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}


export function computeInvoiceAmounts(
  plan: Pick<SubscriptionPlan, "price_cents_monthly" | "monthly_quota_requests" | "features">,
  requestsUsed: number
): { overage_requests: number; amount_cents: number } {
  const quota = plan.monthly_quota_requests;
  const overage = quota >= 0 ? Math.max(0, requestsUsed - quota) : 0;
  const overageCents = Math.ceil(overage / 1000) * overagePriceCentsPer1000(plan as SubscriptionPlan);
  return { overage_requests: overage, amount_cents: plan.price_cents_monthly + overageCents };
}


function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}


export async function generateInvoice(
  subscriptionId: string,
  period?: { start?: Date; end?: Date }
): Promise<Invoice> {
  const subscription = await billingRepository.findSubscriptionById(subscriptionId);
  if (!subscription) {
    throw new AppError("Subscription not found", HTTP_STATUS.NOT_FOUND);
  }
  const plan = await billingRepository.findPlanById(subscription.plan_id);
  if (!plan) {
    throw new AppError("Subscription plan not found", HTTP_STATUS.NOT_FOUND);
  }

  const from = period?.start ?? new Date(subscription.current_period_start);
  const to = period?.end ?? new Date(subscription.current_period_end);
  const requestsUsed = await billingRepository.countUsageForOrganization(
    subscription.organization_id,
    from,
    to
  );

  const { overage_requests, amount_cents } = computeInvoiceAmounts(plan, requestsUsed);

  const invoice = await billingRepository.upsertInvoice({
    subscription_id: subscription.id,
    organization_id: subscription.organization_id,
    user_id: subscription.user_id,
    plan_id: plan.id,
    period_start: toDateOnly(from),
    period_end: toDateOnly(to),
    requests_used: requestsUsed,
    quota_requests: plan.monthly_quota_requests,
    overage_requests,
    amount_cents,
    status: "open",
  });

  await eventService.publishEvent({
    type: "billing.invoice_generated",
    aggregate_type: "invoice",
    aggregate_id: invoice.id,
    user_id: subscription.user_id,
    organization_id: subscription.organization_id,
    payload: {
      invoice_id: invoice.id,
      amount_cents: invoice.amount_cents,
      requests_used: invoice.requests_used,
      overage_requests: invoice.overage_requests,
    },
    event_key: `invoice:${invoice.id}:generated`,
  });

  return invoice;
}


/** Generate invoices for every active subscription (worker scheduled job). */
export async function generateDueInvoices(): Promise<{ generated: number }> {
  const subscriptions = await billingRepository.findAllActiveSubscriptions();
  let generated = 0;
  for (const subscription of subscriptions) {
    try {
      await generateInvoice(subscription.id);
      generated++;
    } catch (error) {
      logger.error(
        `Failed to generate invoice for subscription ${subscription.id}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }
  return { generated };
}


export async function listInvoicesForOrganization(
  userId: string,
  organizationId: string
): Promise<Invoice[]> {
  await assertOrganizationAccess(userId, organizationId);
  return billingRepository.findInvoicesByOrganization(organizationId);
}


export async function payInvoice(
  userId: string,
  invoiceId: string
): Promise<Invoice> {
  const existing = await billingRepository.findInvoiceById(invoiceId);
  if (!existing) {
    throw new AppError("Invoice not found", HTTP_STATUS.NOT_FOUND);
  }
  await assertOrganizationAccess(userId, existing.organization_id);

  if (existing.status === "paid") {
    return existing;
  }

  const invoice = await billingRepository.markInvoicePaid(invoiceId);
  const paid = invoice as Invoice;

  await eventService.publishEvent({
    type: "billing.invoice_paid",
    aggregate_type: "invoice",
    aggregate_id: paid.id,
    user_id: userId,
    organization_id: paid.organization_id,
    payload: { invoice_id: paid.id, amount_cents: paid.amount_cents, provider: "mock" },
    event_key: `invoice:${paid.id}:paid`,
  });

  await notificationService.notifyUser(paid.user_id, {
    organization_id: paid.organization_id,
    type: "billing.invoice_paid",
    title: "Invoice paid",
    message: `Invoice ${paid.id} for ${paid.amount_cents} cents was paid successfully.`,
    channel: "in_app",
    metadata: { invoice_id: paid.id },
  });

  return paid;
}


/**
 * Process a verified payment-provider webhook (mock provider).
 * Idempotent on (provider, provider_event_id).
 */
export async function processPaymentWebhook(input: {
  provider?: string;
  rawBody: string;
}): Promise<{ duplicate: boolean; processed: boolean; type: string | null }> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(input.rawBody) as Record<string, unknown>;
  } catch {
    throw new AppError("Invalid webhook payload", HTTP_STATUS.BAD_REQUEST);
  }

  const provider = typeof input.provider === "string" && input.provider ? input.provider : "mock";
  const providerEventId =
    (typeof parsed.id === "string" ? parsed.id : null) ??
    (typeof parsed.provider_event_id === "string" ? parsed.provider_event_id : null) ??
    (typeof parsed.event_id === "string" ? parsed.event_id : null);
  const type = typeof parsed.type === "string" ? parsed.type : "unknown";
  const data = (parsed.data ?? parsed) as Record<string, unknown>;

  if (!providerEventId) {
    throw new AppError("Missing provider event id", HTTP_STATUS.BAD_REQUEST);
  }

  const recorded = await billingRepository.recordPaymentEvent({
    provider,
    provider_event_id: providerEventId,
    type,
    payload: parsed,
  });

  if (!recorded) {
    return { duplicate: true, processed: false, type };
  }

  const invoiceId = typeof data.invoice_id === "string" ? data.invoice_id : null;
  let processed = false;

  if (invoiceId && (type === "invoice.paid" || type === "payment.succeeded" || type === "payment.completed")) {
    const paid = await billingRepository.markInvoicePaid(invoiceId);
    if (paid) {
      processed = true;
      await eventService.publishEvent({
        type: "billing.invoice_paid",
        aggregate_type: "invoice",
        aggregate_id: paid.id,
        user_id: paid.user_id,
        organization_id: paid.organization_id,
        payload: { invoice_id: paid.id, amount_cents: paid.amount_cents, provider, via: "webhook" },
        event_key: `invoice:${paid.id}:paid`,
      });
    }
  } else if (invoiceId && (type === "invoice.payment_failed" || type === "payment.failed")) {
    const updated = await billingRepository.updateInvoiceStatus(invoiceId, "uncollectible");
    processed = Boolean(updated);
  } else {
    processed = true;
  }

  if (processed) {
    await billingRepository.markPaymentEventProcessed(recorded.id);
  }

  return { duplicate: false, processed, type };
}
