export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_cents_monthly: number;
  monthly_quota_requests: number;
  rate_limit_per_minute: number;
  features: Record<string, unknown>;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export type SubscriptionStatus = "active" | "cancelled" | "past_due" | "trialing";

export interface Subscription {
  id: string;
  organization_id: string;
  user_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  current_period_start: Date;
  current_period_end: Date;
  cancel_at_period_end: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface SubscriptionWithPlan extends Subscription {
  plan_code: string;
  plan_name: string;
  price_cents_monthly: number;
  monthly_quota_requests: number;
}

export type InvoiceStatus = "draft" | "open" | "paid" | "void" | "uncollectible";

export interface Invoice {
  id: string;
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
  currency: string;
  status: InvoiceStatus;
  provider: string;
  provider_invoice_id: string | null;
  metadata: Record<string, unknown>;
  issued_at: Date;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface PaymentEvent {
  id: string;
  provider: string;
  provider_event_id: string;
  type: string;
  payload: Record<string, unknown>;
  processed: boolean;
  created_at: Date;
}
