import pool from "../../../../../packages/database/src/connection.ts";
import type { AuditLog, CreateAuditLogInput } from "./audit-log.model.ts";


/**
 * Create a new audit log entry.
 */
export async function createAuditLog(input: CreateAuditLogInput): Promise<AuditLog> {
  const query = `
    INSERT INTO audit_logs (user_id, organization_id, action, resource_type,
                            resource_id, details, ip_address, user_agent)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, user_id, organization_id, action, resource_type,
              resource_id, details, ip_address, user_agent, created_at
  `;
  const values = [
    input.user_id ?? null,
    input.organization_id ?? null,
    input.action,
    input.resource_type,
    input.resource_id ?? null,
    input.details ?? null,
    input.ip_address ?? null,
    input.user_agent ?? null,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find audit logs with optional filtering.
 */
export async function findAuditLogs(options: {
  userId?: string;
  organizationId?: string;
  action?: string;
  resourceType?: string;
  limit?: number;
  offset?: number;
}): Promise<AuditLog[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (options.userId) {
    conditions.push(`user_id = $${paramIndex++}`);
    values.push(options.userId);
  }
  if (options.organizationId) {
    conditions.push(`organization_id = $${paramIndex++}`);
    values.push(options.organizationId);
  }
  if (options.action) {
    conditions.push(`action = $${paramIndex++}`);
    values.push(options.action);
  }
  if (options.resourceType) {
    conditions.push(`resource_type = $${paramIndex++}`);
    values.push(options.resourceType);
  }

  const whereClause = conditions.length > 0
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const limit = options.limit ?? 100;
  const offset = options.offset ?? 0;

  const query = `
    SELECT id, user_id, organization_id, action, resource_type,
           resource_id, details, ip_address, user_agent, created_at
    FROM audit_logs
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;
  values.push(limit, offset);

  const result = await pool.query(query, values);
  return result.rows;
}
