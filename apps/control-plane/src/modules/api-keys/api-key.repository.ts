import pool from "../../../../../packages/database/src/connection.ts";
import type {
  APIKey,
  CreateAPIKeyInput,
  UpdateAPIKeyInput,
} from "./api-key.model.ts";


/**
 * Create a new API key record.
 */
export async function createAPIKey(
  input: CreateAPIKeyInput
): Promise<APIKey> {
  const query = `
    INSERT INTO api_keys (user_id, organization_id, name, key_prefix, key_hash,
                          scopes, environments, ip_allowlist, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id, user_id, organization_id, name, key_prefix, key_hash,
              scopes, environments, ip_allowlist, expires_at, last_used_at,
              usage_count, is_active, created_at, updated_at, revoked_at
  `;
  const values = [
    input.user_id,
    input.organization_id ?? null,
    input.name,
    input.key_prefix,
    input.key_hash,
    input.scopes ?? [],
    input.environments ?? [],
    input.ip_allowlist ?? [],
    input.expires_at ?? null,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find an API key by its hash (excluding revoked records).
 */
export async function findAPIKeyByHash(
  keyHash: string
): Promise<APIKey | null> {
  const query = `
    SELECT id, user_id, organization_id, name, key_prefix, key_hash,
           scopes, environments, ip_allowlist, expires_at, last_used_at,
           usage_count, is_active, created_at, updated_at, revoked_at
    FROM api_keys
    WHERE key_hash = $1 AND revoked_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [keyHash]);
  return result.rows[0] ?? null;
}


/**
 * Find an API key by ID (excluding revoked records).
 */
export async function findAPIKeyById(id: string): Promise<APIKey | null> {
  const query = `
    SELECT id, user_id, organization_id, name, key_prefix, key_hash,
           scopes, environments, ip_allowlist, expires_at, last_used_at,
           usage_count, is_active, created_at, updated_at, revoked_at
    FROM api_keys
    WHERE id = $1 AND revoked_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}


/**
 * Find API keys by key prefix (excluding revoked records).
 */
export async function findAPIKeysByPrefix(
  keyPrefix: string
): Promise<APIKey[]> {
  const query = `
    SELECT id, user_id, organization_id, name, key_prefix, key_hash,
           scopes, environments, ip_allowlist, expires_at, last_used_at,
           usage_count, is_active, created_at, updated_at, revoked_at
    FROM api_keys
    WHERE key_prefix = $1 AND revoked_at IS NULL
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [keyPrefix]);
  return result.rows;
}


/**
 * Find all API keys for a user.
 */
export async function findAPIKeysByUser(
  userId: string
): Promise<APIKey[]> {
  const query = `
    SELECT id, user_id, organization_id, name, key_prefix, key_hash,
           scopes, environments, ip_allowlist, expires_at, last_used_at,
           usage_count, is_active, created_at, updated_at, revoked_at
    FROM api_keys
    WHERE user_id = $1 AND revoked_at IS NULL
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [userId]);
  return result.rows;
}


/**
 * Find all API keys for an organization.
 */
export async function findAPIKeysByOrganization(
  organizationId: string
): Promise<APIKey[]> {
  const query = `
    SELECT id, user_id, organization_id, name, key_prefix, key_hash,
           scopes, environments, ip_allowlist, expires_at, last_used_at,
           usage_count, is_active, created_at, updated_at, revoked_at
    FROM api_keys
    WHERE organization_id = $1 AND revoked_at IS NULL
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [organizationId]);
  return result.rows;
}


/**
 * Update an API key by ID.
 */
export async function updateAPIKey(
  id: string,
  input: UpdateAPIKeyInput
): Promise<APIKey | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }
  if (input.scopes !== undefined) {
    fields.push(`scopes = $${paramIndex++}`);
    values.push(input.scopes);
  }
  if (input.environments !== undefined) {
    fields.push(`environments = $${paramIndex++}`);
    values.push(input.environments);
  }
  if (input.ip_allowlist !== undefined) {
    fields.push(`ip_allowlist = $${paramIndex++}`);
    values.push(input.ip_allowlist);
  }
  if (input.expires_at !== undefined) {
    fields.push(`expires_at = $${paramIndex++}`);
    values.push(input.expires_at);
  }
  if (input.is_active !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(input.is_active);
  }

  if (fields.length === 0) {
    return findAPIKeyById(id);
  }

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const query = `
    UPDATE api_keys
    SET ${fields.join(", ")}
    WHERE id = $${paramIndex} AND revoked_at IS NULL
    RETURNING id, user_id, organization_id, name, key_prefix, key_hash,
              scopes, environments, ip_allowlist, expires_at, last_used_at,
              usage_count, is_active, created_at, updated_at, revoked_at
  `;
  const result = await pool.query(query, values);
  return result.rows[0] ?? null;
}


/**
 * Revoke an API key by setting revoked_at to NOW().
 */
export async function revokeAPIKey(id: string): Promise<boolean> {
  const query = `
    UPDATE api_keys
    SET revoked_at = NOW(), updated_at = NOW()
    WHERE id = $1 AND revoked_at IS NULL
  `;
  const result = await pool.query(query, [id]);
  return (result.rowCount ?? 0) > 0;
}


/**
 * Record API key usage (update last_used_at and increment usage_count).
 */
export async function recordAPIKeyUsage(
  id: string
): Promise<void> {
  const query = `
    UPDATE api_keys
    SET last_used_at = NOW(), usage_count = usage_count + 1, updated_at = NOW()
    WHERE id = $1 AND revoked_at IS NULL
  `;
  await pool.query(query, [id]);
}
