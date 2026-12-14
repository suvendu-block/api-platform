import crypto from "crypto";
import * as webhookRepository from "./webhook.repository.ts";
import * as notificationService from "../notifications/notification.service.ts";
import type {
  CreateWebhookInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDelivery,
  WebhookWithSecret,
} from "./webhook.model.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";
import {
  CircuitOpenError,
  getCircuitBreaker,
} from "../../../../../packages/shared/src/utils/circuitBreaker.ts";
import { backoffDelay, sleep } from "../../../../../packages/shared/src/utils/retry.ts";
import { logger } from "../../../../../packages/logger/src/logger.ts";


const MAX_ATTEMPTS = 3;
const DELIVERY_TIMEOUT_MS = 5000;


/**
 * Deterministic JSON encoding (sorted keys) used for HMAC signing,
 * so receivers and tests can reproduce the exact signed bytes.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries
    .map(([key, val]) => `${JSON.stringify(key)}:${canonicalStringify(val)}`)
    .join(",")}}`;
}


export function signPayload(secret: string, payload: unknown): string {
  return crypto
    .createHmac("sha256", secret)
    .update(typeof payload === "string" ? payload : canonicalStringify(payload))
    .digest("hex");
}


export async function createWebhook(
  input: CreateWebhookInput
): Promise<WebhookWithSecret> {
  const secret = crypto.randomBytes(32).toString("hex");
  return webhookRepository.createWebhook(input, secret);
}


export async function listWebhooksByUser(userId: string): Promise<Webhook[]> {
  return webhookRepository.findWebhooksByUser(userId);
}


export async function getWebhookById(id: string): Promise<WebhookWithSecret> {
  const webhook = await webhookRepository.findWebhookById(id);
  if (!webhook) {
    throw new AppError("Webhook not found", HTTP_STATUS.NOT_FOUND);
  }
  return webhook;
}


export async function updateWebhook(
  id: string,
  input: UpdateWebhookInput
): Promise<Webhook> {
  const updated = await webhookRepository.updateWebhook(id, input);
  if (!updated) {
    throw new AppError("Webhook not found", HTTP_STATUS.NOT_FOUND);
  }
  return updated;
}


export async function deleteWebhook(id: string): Promise<void> {
  const deleted = await webhookRepository.deleteWebhook(id);
  if (!deleted) {
    throw new AppError("Webhook not found", HTTP_STATUS.NOT_FOUND);
  }
}


export async function listDeliveries(webhookId: string): Promise<WebhookDelivery[]> {
  return webhookRepository.findDeliveriesByWebhook(webhookId);
}


async function attemptDelivery(
  webhook: WebhookWithSecret,
  delivery: WebhookDelivery,
  correlationId?: string
): Promise<{ ok: boolean; statusCode: number | null; responseBody: string | null; error: string | null }> {
  const payloadString = canonicalStringify(delivery.payload);
  const signature = signPayload(webhook.secret, payloadString);

  let host: string;
  try {
    host = new URL(webhook.url).hostname;
  } catch {
    return { ok: false, statusCode: null, responseBody: null, error: `Invalid webhook URL: ${webhook.url}` };
  }

  const breaker = getCircuitBreaker(host);

  try {
    const response = await breaker.execute(async () => {
      return fetch(webhook.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-webhook-id": webhook.id,
          "x-webhook-event": delivery.event_type,
          "x-webhook-delivery": delivery.id,
          "x-webhook-signature": signature,
          ...(correlationId ? { "x-request-id": correlationId } : {}),
        },
        body: payloadString,
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      });
    });

    const text = await response.text().catch(() => "");
    const responseBody = text.slice(0, 1000) || null;
    const ok = response.status >= 200 && response.status < 300;

    return {
      ok,
      statusCode: response.status,
      responseBody,
      error: ok ? null : `Receiver responded with status ${response.status}`,
    };
  } catch (error) {
    if (error instanceof CircuitOpenError) {
      return { ok: false, statusCode: null, responseBody: null, error: error.message };
    }
    return {
      ok: false,
      statusCode: null,
      responseBody: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}


/**
 * Deliver a payload to a webhook with exponential-backoff retries.
 * Each attempt is recorded as its own delivery row. On final failure
 * an email notification is created for the webhook owner.
 */
export async function deliverWebhook(
  webhook: WebhookWithSecret,
  options: {
    eventType: string;
    payload: Record<string, unknown>;
    eventId?: string | null;
    correlationId?: string;
  }
): Promise<WebhookDelivery> {
  let lastDelivery: WebhookDelivery | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const signature = signPayload(webhook.secret, options.payload);
    const delivery = await webhookRepository.createDelivery({
      webhook_id: webhook.id,
      event_id: options.eventId ?? null,
      event_type: options.eventType,
      payload: options.payload,
      signature,
      attempt_number: attempt,
    });
    lastDelivery = delivery;

    const result = await attemptDelivery(webhook, delivery, options.correlationId);

    if (result.ok) {
      await webhookRepository.updateDelivery(delivery.id, {
        status: "success",
        status_code: result.statusCode,
        response_body: result.responseBody,
        error: null,
        delivered_at: new Date(),
      });
      return { ...delivery, status: "success", status_code: result.statusCode, delivered_at: new Date() };
    }

    const isLastAttempt = attempt >= MAX_ATTEMPTS;
    const nextRetryAt = isLastAttempt
      ? null
      : new Date(Date.now() + backoffDelay(attempt, 100, 5000, false));

    await webhookRepository.updateDelivery(delivery.id, {
      status: "failed",
      status_code: result.statusCode,
      response_body: result.responseBody,
      error: result.error,
      next_retry_at: nextRetryAt,
    });
    delivery.status = "failed";
    delivery.status_code = result.statusCode;
    delivery.response_body = result.responseBody;
    delivery.error = result.error;
    delivery.next_retry_at = nextRetryAt;

    if (!isLastAttempt) {
      await sleep(backoffDelay(attempt, 100, 5000, false));
    }
  }

  // Exhausted retries: notify the owner by (simulated) email.
  await notificationService.notifyUser(webhook.user_id, {
    organization_id: webhook.organization_id,
    type: "webhook.delivery_failed",
    title: "Webhook delivery failed",
    message: `Webhook ${webhook.id} failed to deliver event ${options.eventType} after ${MAX_ATTEMPTS} attempts.`,
    channel: "email",
    metadata: { webhook_id: webhook.id, event_type: options.eventType },
  });

  logger.error(`Webhook ${webhook.id} delivery failed after ${MAX_ATTEMPTS} attempts`);

  return lastDelivery as WebhookDelivery;
}


/**
 * Dispatch a domain event to all matching active webhooks.
 * Throws if any delivery ultimately fails (used by event processing retries).
 */
export async function dispatchEventToWebhooks(event: {
  id: string;
  type: string;
  user_id: string | null;
  organization_id: string | null;
  payload: Record<string, unknown>;
  created_at: Date | string;
}): Promise<{ matched: number; delivered: number }> {
  if (event.type.startsWith("webhook.")) {
    return { matched: 0, delivered: 0 };
  }

  const webhooks = await webhookRepository.findMatchingWebhooks(
    event.type,
    event.user_id,
    event.organization_id
  );

  let delivered = 0;
  let firstError: string | null = null;

  for (const webhook of webhooks) {
    const delivery = await deliverWebhook(webhook, {
      eventType: event.type,
      eventId: event.id,
      payload: {
        id: event.id,
        type: event.type,
        created_at: new Date(event.created_at).toISOString(),
        data: event.payload,
      },
    });
    if (delivery.status === "success") {
      delivered++;
    } else if (!firstError) {
      firstError = delivery.error ?? "Webhook delivery failed";
    }
  }

  if (webhooks.length > 0 && delivered < webhooks.length) {
    throw new Error(firstError ?? "One or more webhook deliveries failed");
  }

  return { matched: webhooks.length, delivered };
}


/**
 * Re-deliver an existing failed delivery payload as a fresh attempt series.
 */
export async function retryDelivery(deliveryId: string): Promise<WebhookDelivery> {
  const delivery = await webhookRepository.findDeliveryById(deliveryId);
  if (!delivery) {
    throw new AppError("Webhook delivery not found", HTTP_STATUS.NOT_FOUND);
  }
  const webhook = await getWebhookById(delivery.webhook_id);
  return deliverWebhook(webhook, {
    eventType: delivery.event_type,
    payload: delivery.payload,
    eventId: delivery.event_id,
  });
}
