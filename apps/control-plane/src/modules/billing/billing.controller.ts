import type { Response, NextFunction, Request } from "express";
import { z } from "zod";
import * as billingService from "./billing.service.ts";
import * as billingRepository from "./billing.repository.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import type { Invoice, SubscriptionPlan, SubscriptionWithPlan } from "./billing.model.ts";
import {
  cancelSubscriptionSchema,
  createSubscriptionSchema,
  generateInvoiceSchema,
  invoiceIdParamSchema,
  organizationIdParamSchema,
  payInvoiceSchema,
  subscriptionIdParamSchema,
} from "./billing.validators.ts";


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

function serializePlan(plan: SubscriptionPlan) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    price_cents_monthly: plan.price_cents_monthly,
    monthly_quota_requests: plan.monthly_quota_requests,
    rate_limit_per_minute: plan.rate_limit_per_minute,
    features: plan.features,
    is_active: plan.is_active,
    created_at: plan.created_at,
    updated_at: plan.updated_at,
  };
}

function serializeSubscription(subscription: SubscriptionWithPlan) {
  return {
    id: subscription.id,
    organization_id: subscription.organization_id,
    user_id: subscription.user_id,
    plan_id: subscription.plan_id,
    plan_code: subscription.plan_code,
    plan_name: subscription.plan_name,
    price_cents_monthly: subscription.price_cents_monthly,
    monthly_quota_requests: subscription.monthly_quota_requests,
    status: subscription.status,
    current_period_start: subscription.current_period_start,
    current_period_end: subscription.current_period_end,
    cancel_at_period_end: subscription.cancel_at_period_end,
    created_at: subscription.created_at,
    updated_at: subscription.updated_at,
  };
}

function serializeInvoice(invoice: Invoice) {
  return {
    id: invoice.id,
    subscription_id: invoice.subscription_id,
    organization_id: invoice.organization_id,
    user_id: invoice.user_id,
    plan_id: invoice.plan_id,
    period_start: invoice.period_start,
    period_end: invoice.period_end,
    requests_used: invoice.requests_used,
    quota_requests: invoice.quota_requests,
    overage_requests: invoice.overage_requests,
    amount_cents: invoice.amount_cents,
    currency: invoice.currency,
    status: invoice.status,
    provider: invoice.provider,
    provider_invoice_id: invoice.provider_invoice_id,
    issued_at: invoice.issued_at,
    paid_at: invoice.paid_at,
    created_at: invoice.created_at,
    updated_at: invoice.updated_at,
  };
}

// GET /billing/plans
export async function listPlans(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const plans = await billingService.listPlans();
    return res.status(200).json({
      success: true,
      message: "Subscription plans fetched successfully",
      data: plans.map(serializePlan),
    });
  } catch (error) {
    next(error);
  }
}

// POST /billing/subscriptions
export async function createSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createSubscriptionSchema, { body: req.body }, res)) return;
    const subscription = await billingService.subscribe(
      req.user!.id,
      req.body.organization_id,
      req.body.plan_code
    );
    return res.status(201).json({
      success: true,
      message: "Subscription created successfully",
      data: serializeSubscription(subscription),
    });
  } catch (error) {
    next(error);
  }
}

// GET /billing/subscriptions/organization/:organizationId
export async function getSubscriptionByOrganization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(organizationIdParamSchema, { params: req.params }, res)) return;
    const subscription = await billingService.getSubscriptionForOrganization(
      req.user!.id,
      req.params.organizationId as string
    );
    if (!subscription) {
      return res.status(404).json({ success: false, message: "Subscription not found" });
    }
    return res.status(200).json({
      success: true,
      message: "Subscription fetched successfully",
      data: serializeSubscription(subscription),
    });
  } catch (error) {
    next(error);
  }
}

// POST /billing/subscriptions/:id/cancel
export async function cancelSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(subscriptionIdParamSchema, { params: req.params }, res)) return;
    if (!validateRequest(cancelSubscriptionSchema, { body: req.body ?? {} }, res)) return;
    const atPeriodEnd = req.body?.at_period_end ?? true;
    const subscription = await billingService.cancelSubscription(
      req.user!.id,
      req.params.id as string,
      atPeriodEnd
    );
    return res.status(200).json({
      success: true,
      message: "Subscription cancelled successfully",
      data: serializeSubscription(subscription),
    });
  } catch (error) {
    next(error);
  }
}

// POST /billing/invoices/generate
export async function generateInvoice(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(generateInvoiceSchema, { body: req.body }, res)) return;
    const existing = await billingRepository.findSubscriptionById(req.body.subscription_id);
    if (!existing) {
      throw new AppError("Subscription not found", 404);
    }
    // Throws 403 when the caller does not belong to the organization.
    await billingService.assertOrganizationAccess(req.user!.id, existing.organization_id);

    const invoice = await billingService.generateInvoice(req.body.subscription_id, {
      start: req.body.period_start ? new Date(req.body.period_start) : undefined,
      end: req.body.period_end ? new Date(req.body.period_end) : undefined,
    });
    return res.status(201).json({
      success: true,
      message: "Invoice generated successfully",
      data: serializeInvoice(invoice),
    });
  } catch (error) {
    next(error);
  }
}

// GET /billing/invoices/organization/:organizationId
export async function listInvoicesByOrganization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(organizationIdParamSchema, { params: req.params }, res)) return;
    const invoices = await billingService.listInvoicesForOrganization(
      req.user!.id,
      req.params.organizationId as string
    );
    return res.status(200).json({
      success: true,
      message: "Invoices fetched successfully",
      data: invoices.map(serializeInvoice),
    });
  } catch (error) {
    next(error);
  }
}

// POST /billing/invoices/:id/pay
export async function payInvoice(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(invoiceIdParamSchema, { params: req.params }, res)) return;
    if (!validateRequest(payInvoiceSchema, { body: req.body ?? {} }, res)) return;
    const invoice = await billingService.payInvoice(req.user!.id, req.params.id as string);
    return res.status(200).json({
      success: true,
      message: "Invoice paid successfully",
      data: serializeInvoice(invoice),
    });
  } catch (error) {
    next(error);
  }
}

// POST /billing/webhook (raw-body capture enabled in server.ts for this path)
export async function paymentWebhook(
  req: Request & { rawBody?: string },
  res: Response,
  next: NextFunction
) {
  try {
    const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
    const signature = req.headers["x-billing-signature"] as string | undefined;

    if (!billingService.verifyBillingSignature(rawBody, signature)) {
      return res.status(401).json({
        success: false,
        message: "Invalid billing webhook signature",
      });
    }

    const result = await billingService.processPaymentWebhook({
      provider: req.headers["x-billing-provider"] as string | undefined,
      rawBody,
    });

    return res.status(200).json({
      success: true,
      message: result.duplicate ? "Duplicate payment event ignored" : "Payment event processed",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
