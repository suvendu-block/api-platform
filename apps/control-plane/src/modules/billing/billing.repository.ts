import pool from "../../../../../packages/database/src/connection.ts";
import type {
  Invoice,
  PaymentEvent,
  SubscriptionPlan,
  SubscriptionWithPlan,
} from "./billing.model.ts";


export async function findPlans(): Promise<SubscriptionPlan[]> {
  const result = await pool.query(
    `SELECT id, code, name, description, price_cents_monthly, monthly_quota_requests,
            rate_limit_per_minute, features, is_active, created_at, updated_at
     FROM subscription_plans
     WHERE is_active = TRUE
     ORDER BY price_cents_monthly ASC`
  );
  return result.rows;
}


export async function findPlanByCode(code: string): Promise<SubscriptionPlan | null> {
  const result = await pool.query(
    `SELECT id, code, name, description, price_cents_monthly, monthly_quota_requests,
            rate_limit_per_minute, features, is_active, created_at, updated_at
     FROM subscription_plans
     WHERE code = $1
     LIMIT 1`,
    [code]
  );
  return result.rows[0] ?? null;
}


export async function findPlanById(id: string): Promise<SubscriptionPlan | null> {
  const result = await pool.query(
    `SELECT id, code, name, description, price_cents_monthly, monthly_quota_requests,
            rate_limit_per_minute, features, is_active, created_at, updated_at
     FROM subscription_plans
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}


/**
 * True when the user owns the organization or is a member of it.
 * Returns false when the organization does not exist.
 */
export async function userHasOrgAccess(userId: string, organizationId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM organizations WHERE id = $1 AND owner_id = $2
     UNION
     SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id = $2
     LIMIT 1`,
    [organizationId, userId]
  );
  return (result.rowCount ?? 0) > 0;
}


export async function organizationExists(organizationId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM organizations WHERE id = $1 LIMIT 1`,
    [organizationId]
  );
  return (result.rowCount ?? 0) > 0;
}


const SUBSCRIPTION_SELECT = `
  s.id, s.organization_id, s.user_id, s.plan_id, s.status,
  s.current_period_start, s.current_period_end, s.cancel_at_period_end,
  s.created_at, s.updated_at,
  p.code AS plan_code, p.name AS plan_name,
  p.price_cents_monthly, p.monthly_quota_requests
`;


/**
 * Upsert: one subscription per organization (organization_id is UNIQUE).
 */
export async function upsertSubscription(input: {
  organization_id: string;
  user_id: string;
  plan_id: string;
}): Promise<SubscriptionWithPlan> {
  const query = `
    INSERT INTO subscriptions (organization_id, user_id, plan_id, status, current_period_start, current_period_end)
    VALUES ($1, $2, $3, 'active', NOW(), NOW() + INTERVAL '30 days')
    ON CONFLICT (organization_id) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      plan_id = EXCLUDED.plan_id,
      status = 'active',
      cancel_at_period_end = FALSE,
      current_period_start = NOW(),
      current_period_end = NOW() + INTERVAL '30 days',
      updated_at = NOW()
    RETURNING id
  `;
  const inserted = await pool.query(query, [
    input.organization_id,
    input.user_id,
    input.plan_id,
  ]);
  const subscription = await findSubscriptionById(inserted.rows[0].id);
  return subscription as SubscriptionWithPlan;
}


export async function findSubscriptionByOrganization(
  organizationId: string
): Promise<SubscriptionWithPlan | null> {
  const result = await pool.query(
    `SELECT ${SUBSCRIPTION_SELECT}
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.organization_id = $1
     LIMIT 1`,
    [organizationId]
  );
  return result.rows[0] ?? null;
}


export async function findSubscriptionById(
  id: string
): Promise<SubscriptionWithPlan | null> {
  const result = await pool.query(
    `SELECT ${SUBSCRIPTION_SELECT}
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}


export async function findAllActiveSubscriptions(): Promise<SubscriptionWithPlan[]> {
  const result = await pool.query(
    `SELECT ${SUBSCRIPTION_SELECT}
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.status = 'active'
     ORDER BY s.created_at ASC`
  );
  return result.rows;
}


export async function cancelSubscription(
  id: string,
  atPeriodEnd: boolean
): Promise<SubscriptionWithPlan | null> {
  const result = await pool.query(
    `UPDATE subscriptions
     SET status = CASE WHEN $2 THEN status ELSE 'cancelled' END,
         cancel_at_period_end = $2,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [id, atPeriodEnd]
  );
  if (!result.rows[0]) return null;
  return findSubscriptionById(id);
}


/**
 * Count billable requests for an organization in a window.
 * Usage rows may carry the organization id directly, or only the
 * requesting user (owner/members) — count both attributions.
 */
export async function countUsageForOrganization(
  organizationId: string,
  from: Date,
  to: Date
): Promise<number> {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM usage_records
     WHERE created_at >= $2 AND created_at < $3
       AND (
         organization_id = $1
         OR (
           organization_id IS NULL
           AND user_id IN (
             SELECT owner_id FROM organizations WHERE id = $1
             UNION
             SELECT user_id FROM organization_members WHERE organization_id = $1
           )
         )
       )`,
    [organizationId, from, to]
  );
  return result.rows[0].count as number;
}


const INVOICE_COLUMNS = `
  id, subscription_id, organization_id, user_id, plan_id, period_start, period_end,
  requests_used, quota_requests, overage_requests, amount_cents, currency, status,
  provider, provider_invoice_id, metadata, issued_at, paid_at, created_at, updated_at
`;


/**
 * Idempotent invoice upsert per (subscription, period) — regenerating
 * an invoice for the same period updates amounts instead of duplicating.
 */
export async function upsertInvoice(input: {
  subscription_id: string;
  organization_id: string;
  user_id: string;
  plan_id: string;
  period_start: string;
  period_end: string;
  requests_used: number;
  quota_requests: number;
  overage_requests: number;
  amount_cents: number;
  status?: string;
}): Promise<Invoice> {
  const providerInvoiceId = `mock_inv_${crypto.randomUUID().slice(0, 8)}`;
  const query = `
    INSERT INTO invoices (subscription_id, organization_id, user_id, plan_id, period_start, period_end,
                          requests_used, quota_requests, overage_requests, amount_cents,
                          status, provider, provider_invoice_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'mock', $12)
    ON CONFLICT (subscription_id, period_start, period_end) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      plan_id = EXCLUDED.plan_id,
      requests_used = EXCLUDED.requests_used,
      quota_requests = EXCLUDED.quota_requests,
      overage_requests = EXCLUDED.overage_requests,
      amount_cents = EXCLUDED.amount_cents,
      status = CASE WHEN invoices.status = 'paid' THEN invoices.status ELSE EXCLUDED.status END,
      updated_at = NOW()
    RETURNING ${INVOICE_COLUMNS}
  `;
  const result = await pool.query(query, [
    input.subscription_id,
    input.organization_id,
    input.user_id,
    input.plan_id,
    input.period_start,
    input.period_end,
    input.requests_used,
    input.quota_requests,
    input.overage_requests,
    input.amount_cents,
    input.status ?? "open",
    providerInvoiceId,
  ]);
  return result.rows[0];
}


export async function findInvoiceById(id: string): Promise<Invoice | null> {
  const result = await pool.query(
    `SELECT ${INVOICE_COLUMNS} FROM invoices WHERE id = $1 LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}


export async function findInvoicesByOrganization(
  organizationId: string,
  limit = 100
): Promise<Invoice[]> {
  const result = await pool.query(
    `SELECT ${INVOICE_COLUMNS} FROM invoices
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [organizationId, limit]
  );
  return result.rows;
}


export async function findInvoicesBySubscription(
  subscriptionId: string
): Promise<Invoice[]> {
  const result = await pool.query(
    `SELECT ${INVOICE_COLUMNS} FROM invoices
     WHERE subscription_id = $1
     ORDER BY created_at DESC`,
    [subscriptionId]
  );
  return result.rows;
}


export async function markInvoicePaid(id: string): Promise<Invoice | null> {
  const result = await pool.query(
    `UPDATE invoices
     SET status = 'paid', paid_at = NOW(), updated_at = NOW()
     WHERE id = $1
     RETURNING ${INVOICE_COLUMNS}`,
    [id]
  );
  return result.rows[0] ?? null;
}


export async function updateInvoiceStatus(
  id: string,
  status: string
): Promise<Invoice | null> {
  const result = await pool.query(
    `UPDATE invoices SET status = $2, updated_at = NOW() WHERE id = $1
     RETURNING ${INVOICE_COLUMNS}`,
    [id, status]
  );
  return result.rows[0] ?? null;
}


/**
 * Record a payment provider event idempotently.
 * Returns null when (provider, provider_event_id) was already recorded.
 */
export async function recordPaymentEvent(input: {
  provider: string;
  provider_event_id: string;
  type: string;
  payload: Record<string, unknown>;
}): Promise<PaymentEvent | null> {
  const result = await pool.query(
    `INSERT INTO payment_events (provider, provider_event_id, type, payload)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (provider, provider_event_id) DO NOTHING
     RETURNING id, provider, provider_event_id, type, payload, processed, created_at`,
    [input.provider, input.provider_event_id, input.type, input.payload]
  );
  return result.rows[0] ?? null;
}


export async function markPaymentEventProcessed(id: string): Promise<void> {
  await pool.query(
    `UPDATE payment_events SET processed = TRUE WHERE id = $1`,
    [id]
  );
}
