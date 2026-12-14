import type { Request, Response, NextFunction } from "express";
import * as billingRepository from "../modules/billing/billing.repository.ts";


const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


/**
 * Quota guard: when a request carries an x-organization-id header and
 * that organization has an active subscription, reject with 429 once
 * the plan's monthly request quota for the current period is exhausted.
 * Requests without a header/subscription pass through (other plans/
 * keys/rate limits still apply). Fail-open on lookup errors.
 */
export async function quotaGuard(req: Request, res: Response, next: NextFunction) {
  try {
    const headerOrgId = req.headers["x-organization-id"];
    if (typeof headerOrgId !== "string" || !UUID_REGEX.test(headerOrgId)) {
      return next();
    }

    const subscription = await billingRepository.findSubscriptionByOrganization(headerOrgId);
    if (!subscription || subscription.status !== "active") {
      return next();
    }

    const quota = subscription.monthly_quota_requests;
    if (quota < 0) {
      return next();
    }

    const used = await billingRepository.countUsageForOrganization(
      headerOrgId,
      new Date(subscription.current_period_start),
      new Date(subscription.current_period_end)
    );

    if (used >= quota) {
      return res.status(429).json({
        success: false,
        message: "Monthly quota exceeded for this organization",
        data: {
          quota_requests: quota,
          requests_used: used,
          current_period_start: subscription.current_period_start,
          current_period_end: subscription.current_period_end,
          plan_code: subscription.plan_code,
        },
      });
    }

    next();
  } catch {
    next();
  }
}
