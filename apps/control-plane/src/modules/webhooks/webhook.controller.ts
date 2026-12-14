import type { Response, NextFunction } from "express";
import { z } from "zod";
import * as webhookService from "./webhook.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import type { TracedRequest } from "../../middleware/correlationId.ts";
import type { Webhook, WebhookDelivery } from "./webhook.model.ts";
import {
  createWebhookSchema,
  deliveryIdSchema,
  updateWebhookSchema,
  webhookIdSchema,
} from "./webhook.validators.ts";


function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

function serializeWebhook(webhook: Webhook) {
  return {
    id: webhook.id,
    user_id: webhook.user_id,
    organization_id: webhook.organization_id,
    name: webhook.name,
    url: webhook.url,
    description: webhook.description,
    events: webhook.events,
    is_active: webhook.is_active,
    created_at: webhook.created_at,
    updated_at: webhook.updated_at,
  };
}

function serializeDelivery(delivery: WebhookDelivery) {
  return {
    id: delivery.id,
    webhook_id: delivery.webhook_id,
    event_id: delivery.event_id,
    event_type: delivery.event_type,
    payload: delivery.payload,
    status: delivery.status,
    status_code: delivery.status_code,
    response_body: delivery.response_body,
    signature: delivery.signature,
    attempt_number: delivery.attempt_number,
    error: delivery.error,
    next_retry_at: delivery.next_retry_at,
    delivered_at: delivery.delivered_at,
    created_at: delivery.created_at,
    updated_at: delivery.updated_at,
  };
}

async function assertOwnership(req: AuthenticatedRequest, res: Response, webhookId: string) {
  const webhook = await webhookService.getWebhookById(webhookId);
  if (webhook.user_id !== req.user!.id) {
    res.status(403).json({ success: false, message: "Not authorized to access this webhook" });
    return null;
  }
  return webhook;
}

// POST /webhooks
export async function createWebhook(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createWebhookSchema, { body: req.body }, res)) return;
    const webhook = await webhookService.createWebhook({
      user_id: req.user!.id,
      organization_id: req.body.organization_id ?? null,
      name: req.body.name,
      url: req.body.url,
      description: req.body.description,
      events: req.body.events,
      is_active: req.body.is_active,
    });
    return res.status(201).json({
      success: true,
      message: "Webhook created successfully",
      data: {
        ...serializeWebhook(webhook),
        // Signing secret is returned only once, at creation time.
        signing_secret: webhook.secret,
      },
    });
  } catch (error) {
    next(error);
  }
}

// GET /webhooks
export async function listWebhooks(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const webhooks = await webhookService.listWebhooksByUser(req.user!.id);
    return res.status(200).json({
      success: true,
      message: "Webhooks fetched successfully",
      data: webhooks.map(serializeWebhook),
    });
  } catch (error) {
    next(error);
  }
}

// GET /webhooks/:id
export async function getWebhookById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(webhookIdSchema, { params: req.params }, res)) return;
    const webhook = await assertOwnership(req, res, req.params.id as string);
    if (!webhook) return;
    return res.status(200).json({
      success: true,
      message: "Webhook fetched successfully",
      data: serializeWebhook(webhook),
    });
  } catch (error) {
    next(error);
  }
}

// PUT /webhooks/:id
export async function updateWebhook(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(webhookIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(updateWebhookSchema, { body: req.body }, res)) return;
    const existing = await assertOwnership(req, res, req.params.id as string);
    if (!existing) return;
    const webhook = await webhookService.updateWebhook(req.params.id as string, req.body);
    return res.status(200).json({
      success: true,
      message: "Webhook updated successfully",
      data: serializeWebhook(webhook),
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /webhooks/:id
export async function deleteWebhook(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(webhookIdSchema, { params: req.params }, res)) return;
    const existing = await assertOwnership(req, res, req.params.id as string);
    if (!existing) return;
    await webhookService.deleteWebhook(req.params.id as string);
    return res.status(200).json({
      success: true,
      message: "Webhook deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

// POST /webhooks/:id/test - send a ping delivery immediately
export async function testWebhook(
  req: AuthenticatedRequest & TracedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(webhookIdSchema, { params: req.params }, res)) return;
    const webhook = await assertOwnership(req, res, req.params.id as string);
    if (!webhook) return;

    const delivery = await webhookService.deliverWebhook(webhook, {
      eventType: "webhook.test",
      payload: {
        event: "ping",
        test: true,
        webhook_id: webhook.id,
        timestamp: new Date().toISOString(),
      },
      correlationId: req.correlationId,
    });

    return res.status(200).json({
      success: true,
      message: "Webhook test delivery completed",
      data: serializeDelivery(delivery),
    });
  } catch (error) {
    next(error);
  }
}

// GET /webhooks/:id/deliveries
export async function listWebhookDeliveries(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(webhookIdSchema, { params: req.params }, res)) return;
    const existing = await assertOwnership(req, res, req.params.id as string);
    if (!existing) return;
    const deliveries = await webhookService.listDeliveries(req.params.id as string);
    return res.status(200).json({
      success: true,
      message: "Webhook deliveries fetched successfully",
      data: deliveries.map(serializeDelivery),
    });
  } catch (error) {
    next(error);
  }
}

// POST /webhooks/:id/deliveries/:deliveryId/retry
export async function retryWebhookDelivery(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(deliveryIdSchema, { params: req.params }, res)) return;
    const existing = await assertOwnership(req, res, req.params.id as string);
    if (!existing) return;

    const deliveries = await webhookService.listDeliveries(req.params.id as string);
    const target = deliveries.find((d) => d.id === req.params.deliveryId);
    if (!target) {
      return res.status(404).json({ success: false, message: "Webhook delivery not found" });
    }

    const delivery = await webhookService.retryDelivery(target.id);
    return res.status(200).json({
      success: true,
      message: "Webhook delivery retried",
      data: serializeDelivery(delivery),
    });
  } catch (error) {
    next(error);
  }
}
