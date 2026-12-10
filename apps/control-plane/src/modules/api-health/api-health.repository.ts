import pool from "../../../../../packages/database/src/connection.ts";
import type { ApiHealth } from "./api-health.model.ts";


/**
 * Create a new health check record.
 */
export async function createApiHealthRecord(
  input: Omit<ApiHealth, "id" | "checked_at">
): Promise<ApiHealth> {
  const query = `
    INSERT INTO api_health (api_id, status, response_time, status_code, error_message)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, api_id, status, response_time, status_code, error_message, checked_at
  `;
  const values = [
    input.api_id,
    input.status,
    input.response_time ?? null,
    input.status_code ?? null,
    input.error_message ?? null,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Get the latest health check record for an API.
 */
export async function getLatestApiHealth(
  apiId: string
): Promise<ApiHealth | null> {
  const query = `
    SELECT id, api_id, status, response_time, status_code, error_message, checked_at
    FROM api_health
    WHERE api_id = $1
    ORDER BY checked_at DESC
    LIMIT 1
  `;
  const result = await pool.query(query, [apiId]);
  return result.rows[0] ?? null;
}


/**
 * Get health check history for an API.
 */
export async function getApiHealthHistory(
  apiId: string,
  limit: number = 50
): Promise<ApiHealth[]> {
  const query = `
    SELECT id, api_id, status, response_time, status_code, error_message, checked_at
    FROM api_health
    WHERE api_id = $1
    ORDER BY checked_at DESC
    LIMIT $2
  `;
  const result = await pool.query(query, [apiId, limit]);
  return result.rows;
}
