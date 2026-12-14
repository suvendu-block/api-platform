import pool from "../../../../../packages/database/src/connection.ts";
import type {
  CreateDeliveryInput,
  CreateWebhookInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDelivery,
  WebhookWithSecret,
} from "./webhook.model.ts";


const WEBHOOK_COLUMNS = `
  id, user_id, organization_id, name, url, description, events,
  is_active, created_at, updated_at
`;


export async function createWebhook(
  input: CreateWebhookInput,
  secret: string
): Promise<WebhookWithSecret> {
  const query = `
    INSERT INTO webhooks (user_id, organization_id, name, url, description, events, secret, is_active)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, user_id, organization_id, name, url, description, events,
              secret, is_active, created_at, updated_at
  `;
  const result = await pool.query(query, [
    input.user_id,
    input.organization_id ?? null,
    input.name ?? null,
    input.url,
    input.description ?? null,
    input.events ?? ["*"],
    secret,
    input.is_active ?? true,
  ]);
  return result.rows[0];
}


export async function findWebhookById(id: string): Promise<WebhookWithSecret | null> {
  const query = `
    SELECT id, user_id, organization_id, name, url, description, events,
           secret, is_active, created_at, updated_at
    FROM webhooks
    WHERE id = $1
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}


export async function findWebhooksByUser(userId: string): Promise<Webhook[]> {
  const query = `
    SELECT ${WEBHOOK_COLUMNS}
    FROM webhooks
    WHERE user_id = $1
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [userId]);
  return result.rows;
}


/**
 * Active webhooks subscribed to an event type for a user/organization.
 */
export async function findMatchingWebhooks(
  eventType: string,
  userId: string | null,
  organizationId: string | null
): Promise<WebhookWithSecret[]> {
  const query = `
    SELECT id, user_id, organization_id, name, url, description, events,
           secret, is_active, created_at, updated_at
    FROM webhooks
    WHERE is_active = TRUE
      AND ('*' = ANY(events) OR $1::text = ANY(events))
      AND (
        ($2::uuid IS NOT NULL AND user_id = $2::uuid)
        OR ($3::uuid IS NOT NULL AND organization_id = $3::uuid)
      )
    ORDER BY created_at ASC
  `;
  const result = await pool.query(query, [eventType, userId, organizationId]);
  return result.rows;
}


export async function updateWebhook(
  id: string,
  input: UpdateWebhookInput
): Promise<Webhook | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }
  if (input.url !== undefined) {
    fields.push(`url = $${paramIndex++}`);
    values.push(input.url);
  }
  if (input.description !== undefined) {
    fields.push(`description = $${paramIndex++}`);
    values.push(input.description);
  }
  if (input.events !== undefined) {
    fields.push(`events = $${paramIndex++}`);
    values.push(input.events);
  }
  if (input.is_active !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(input.is_active);
  }

  if (fields.length === 0) {
    const existing = await findWebhookById(id);
    return existing;
  }

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const query = `
    UPDATE webhooks
    SET ${fields.join(", ")}
    WHERE id = $${paramIndex}
    RETURNING ${WEBHOOK_COLUMNS}
  `;
  const result = await pool.query(query, values);
  return result.rows[0] ?? null;
}


export async function deleteWebhook(id: string): Promise<boolean> {
  const result = await pool.query(`DELETE FROM webhooks WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}


export async function createDelivery(
  input: CreateDeliveryInput
): Promise<WebhookDelivery> {
  const query = `
    INSERT INTO webhook_deliveries (webhook_id, event_id, event_type, payload, signature, attempt_number)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, webhook_id, event_id, event_type, payload, status, status_code,
              response_body, signature, attempt_number, error, next_retry_at,
              created_at, updated_at, delivered_at
  `;
  const result = await pool.query(query, [
    input.webhook_id,
    input.event_id ?? null,
    input.event_type,
    input.payload,
    input.signature ?? null,
    input.attempt_number,
  ]);
  return result.rows[0];
}


export async function updateDelivery(
  id: string,
  fields: {
    status?: string;
    status_code?: number | null;
    response_body?: string | null;
    error?: string | null;
    next_retry_at?: Date | null;
    delivered_at?: Date | null;
  }
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      sets.push(`${key} = $${paramIndex++}`);
      values.push(value);
    }
  }
  if (sets.length === 0) return;
  sets.push(`updated_at = NOW()`);
  values.push(id);

  await pool.query(
    `UPDATE webhook_deliveries SET ${sets.join(", ")} WHERE id = $${paramIndex}`,
    values
  );
}


export async function findDeliveriesByWebhook(
  webhookId: string,
  limit = 100
): Promise<WebhookDelivery[]> {
  const query = `
    SELECT id, webhook_id, event_id, event_type, payload, status, status_code,
           response_body, signature, attempt_number, error, next_retry_at,
           created_at, updated_at, delivered_at
    FROM webhook_deliveries
    WHERE webhook_id = $1
    ORDER BY created_at DESC
    LIMIT $2
  `;
  const result = await pool.query(query, [webhookId, limit]);
  return result.rows;
}


export async function findDeliveryById(id: string): Promise<WebhookDelivery | null> {
  const query = `
    SELECT id, webhook_id, event_id, event_type, payload, status, status_code,
           response_body, signature, attempt_number, error, next_retry_at,
           created_at, updated_at, delivered_at
    FROM webhook_deliveries
    WHERE id = $1
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}
