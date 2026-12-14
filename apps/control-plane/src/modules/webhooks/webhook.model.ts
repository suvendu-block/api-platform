export interface Webhook {
  id: string;
  user_id: string;
  organization_id: string | null;
  name: string | null;
  url: string;
  description: string | null;
  events: string[];
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface WebhookWithSecret extends Webhook {
  secret: string;
}

export interface CreateWebhookInput {
  user_id: string;
  organization_id?: string | null;
  name?: string;
  url: string;
  description?: string;
  events?: string[];
  is_active?: boolean;
}

export interface UpdateWebhookInput {
  name?: string;
  url?: string;
  description?: string;
  events?: string[];
  is_active?: boolean;
}

export type DeliveryStatus = "pending" | "success" | "failed";

export interface WebhookDelivery {
  id: string;
  webhook_id: string;
  event_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  status: DeliveryStatus;
  status_code: number | null;
  response_body: string | null;
  signature: string | null;
  attempt_number: number;
  error: string | null;
  next_retry_at: Date | null;
  created_at: Date;
  updated_at: Date;
  delivered_at: Date | null;
}

export interface CreateDeliveryInput {
  webhook_id: string;
  event_id?: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  signature?: string | null;
  attempt_number: number;
}
