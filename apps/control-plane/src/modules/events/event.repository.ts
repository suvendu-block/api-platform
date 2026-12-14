import type { Pool, PoolClient } from "pg";
import pool from "../../../../../packages/database/src/connection.ts";
import type {
  DomainEvent,
  EventDelivery,
  PublishEventInput,
  ScheduledJobRun,
} from "./event.model.ts";


type Queryable = Pool | PoolClient;

const EVENT_COLUMNS = `
  id, type, aggregate_type, aggregate_id, user_id, organization_id, payload,
  status, attempts, max_attempts, last_error, event_key, created_at, updated_at, processed_at
`;


/**
 * Insert an outbox event. Pass a transaction client to publish inside the
 * caller's transaction (transactional outbox). `event_key` is unique:
 * re-publishing the same key returns the existing row (idempotent producer).
 */
export async function insertEvent(
  input: PublishEventInput,
  client: Queryable = pool
): Promise<DomainEvent> {
  const query = `
    INSERT INTO events (type, aggregate_type, aggregate_id, user_id, organization_id, payload, event_key, max_attempts)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (event_key) DO NOTHING
    RETURNING ${EVENT_COLUMNS}
  `;
  const result = await client.query(query, [
    input.type,
    input.aggregate_type ?? null,
    input.aggregate_id ?? null,
    input.user_id ?? null,
    input.organization_id ?? null,
    input.payload ?? {},
    input.event_key ?? null,
    input.max_attempts ?? 3,
  ]);

  if (result.rows[0]) return result.rows[0];

  // Conflict on event_key: return the original event.
  const existing = await client.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE event_key = $1 LIMIT 1`,
    [input.event_key]
  );
  return existing.rows[0];
}


export async function findEventById(id: string): Promise<DomainEvent | null> {
  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}


export async function findPendingEvents(limit = 50): Promise<DomainEvent[]> {
  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events
     WHERE status = 'pending'
     ORDER BY created_at ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}


function buildScopeClause(userId: string, values: unknown[]): string {
  values.push(userId);
  return `(
    user_id = $${values.length}
    OR organization_id IN (
      SELECT id FROM organizations WHERE owner_id = $${values.length}
      UNION
      SELECT organization_id FROM organization_members WHERE user_id = $${values.length}
    )
  )`;
}


export async function findEventsForUser(
  userId: string,
  filters: { status?: string; type?: string; organization_id?: string; limit?: number } = {}
): Promise<DomainEvent[]> {
  const values: unknown[] = [];
  const clauses: string[] = [buildScopeClause(userId, values)];

  if (filters.status) {
    values.push(filters.status);
    clauses.push(`status = $${values.length}`);
  }
  if (filters.type) {
    values.push(filters.type);
    clauses.push(`type = $${values.length}`);
  }
  if (filters.organization_id) {
    values.push(filters.organization_id);
    clauses.push(`organization_id = $${values.length}`);
  }

  values.push(filters.limit ?? 100);
  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events
     WHERE ${clauses.join(" AND ")}
     ORDER BY created_at DESC
     LIMIT $${values.length}`,
    values
  );
  return result.rows;
}


export async function isEventProcessedBy(eventId: string, consumer: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM processed_events WHERE event_id = $1 AND consumer = $2 LIMIT 1`,
    [eventId, consumer]
  );
  return (result.rowCount ?? 0) > 0;
}


export async function recordProcessedEvent(
  eventId: string,
  consumer: string
): Promise<void> {
  await pool.query(
    `INSERT INTO processed_events (event_id, consumer) VALUES ($1, $2)
     ON CONFLICT (event_id, consumer) DO NOTHING`,
    [eventId, consumer]
  );
}


export async function insertEventDelivery(input: {
  event_id: string;
  consumer: string;
  status: string;
  error?: string | null;
  attempts?: number;
}): Promise<EventDelivery> {
  const result = await pool.query(
    `INSERT INTO event_deliveries (event_id, consumer, status, error, attempts)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, event_id, consumer, status, error, attempts, created_at`,
    [input.event_id, input.consumer, input.status, input.error ?? null, input.attempts ?? 1]
  );
  return result.rows[0];
}


export async function updateEventStatus(
  id: string,
  fields: {
    status?: string;
    attempts?: number;
    last_error?: string | null;
    processed_at?: Date | null;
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
    `UPDATE events SET ${sets.join(", ")} WHERE id = $${paramIndex}`,
    values
  );
}


export async function resetEventForRetry(id: string): Promise<DomainEvent | null> {
  const result = await pool.query(
    `UPDATE events
     SET status = 'pending', attempts = 0, last_error = NULL, processed_at = NULL, updated_at = NOW()
     WHERE id = $1
     RETURNING ${EVENT_COLUMNS}`,
    [id]
  );
  return result.rows[0] ?? null;
}


export async function getEventStats(userId?: string) {
  const values: unknown[] = [];
  let where = "";
  if (userId) {
    where = `WHERE ${buildScopeClause(userId, values)}`;
  }
  const byStatus = await pool.query(
    `SELECT status, COUNT(*)::int AS count FROM events ${where} GROUP BY status ORDER BY status`,
    values
  );
  const total = await pool.query(
    `SELECT COUNT(*)::int AS total FROM events ${where}`,
    values
  );
  return {
    total: total.rows[0].total as number,
    by_status: Object.fromEntries(
      byStatus.rows.map((r: any) => [r.status, r.count as number])
    ) as Record<string, number>,
  };
}


export async function insertScheduledJobRun(input: {
  job_name: string;
  status: string;
  details?: Record<string, unknown> | null;
  error?: string | null;
  started_at?: Date;
  finished_at?: Date | null;
}): Promise<ScheduledJobRun> {
  const result = await pool.query(
    `INSERT INTO scheduled_job_runs (job_name, status, details, error, started_at, finished_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, job_name, status, details, error, started_at, finished_at`,
    [
      input.job_name,
      input.status,
      input.details ?? null,
      input.error ?? null,
      input.started_at ?? new Date(),
      input.finished_at ?? null,
    ]
  );
  return result.rows[0];
}


export async function findScheduledJobRuns(limit = 50): Promise<ScheduledJobRun[]> {
  const result = await pool.query(
    `SELECT id, job_name, status, details, error, started_at, finished_at
     FROM scheduled_job_runs
     ORDER BY started_at DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}
