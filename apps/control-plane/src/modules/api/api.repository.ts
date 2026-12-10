import pool from "../../../../../packages/database/src/connection.ts";
import type {
  API,
  CreateAPIInput,
  UpdateAPIInput,
  APIVersion,
  CreateAPIVersionInput,
  APIEndpoint,
  CreateAPIEndpointInput,
} from "./api.model.ts";


/**
 * Create a new API record.
 */
export async function createAPI(input: CreateAPIInput): Promise<API> {
  const query = `
    INSERT INTO apis (name, description, slug, organization_id, owner_id, base_url,
                      category, tags, health_check_path, health_check_interval)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id, name, description, slug, organization_id, owner_id, base_url,
              is_published, is_active, category, tags, health_check_path,
              health_check_interval, created_at, updated_at, deleted_at
  `;
  const values = [
    input.name,
    input.description ?? null,
    input.slug,
    input.organization_id,
    input.owner_id,
    input.base_url,
    input.category ?? null,
    input.tags ?? null,
    input.health_check_path ?? "/health",
    input.health_check_interval ?? 60,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find an API by its ID (excluding soft-deleted records).
 */
export async function findAPIById(id: string): Promise<API | null> {
  const query = `
    SELECT id, name, description, slug, organization_id, owner_id, base_url,
           is_published, is_active, category, tags, health_check_path,
           health_check_interval, created_at, updated_at, deleted_at
    FROM apis
    WHERE id = $1 AND deleted_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}


/**
 * Find an API by its slug (excluding soft-deleted records).
 */
export async function findAPIBySlug(slug: string): Promise<API | null> {
  const query = `
    SELECT id, name, description, slug, organization_id, owner_id, base_url,
           is_published, is_active, category, tags, health_check_path,
           health_check_interval, created_at, updated_at, deleted_at
    FROM apis
    WHERE slug = $1 AND deleted_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [slug]);
  return result.rows[0] ?? null;
}


/**
 * Find APIs by organization ID (excluding soft-deleted records).
 */
export async function findAPIsByOrganization(
  organizationId: string
): Promise<API[]> {
  const query = `
    SELECT id, name, description, slug, organization_id, owner_id, base_url,
           is_published, is_active, category, tags, health_check_path,
           health_check_interval, created_at, updated_at, deleted_at
    FROM apis
    WHERE organization_id = $1 AND deleted_at IS NULL
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [organizationId]);
  return result.rows;
}


/**
 * Find all published and active APIs.
 */
export async function findPublishedAPIs(): Promise<API[]> {
  const query = `
    SELECT id, name, description, slug, organization_id, owner_id, base_url,
           is_published, is_active, category, tags, health_check_path,
           health_check_interval, created_at, updated_at, deleted_at
    FROM apis
    WHERE is_published = TRUE AND is_active = TRUE AND deleted_at IS NULL
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query);
  return result.rows;
}


/**
 * Update an API by ID.
 */
export async function updateAPI(
  id: string,
  input: UpdateAPIInput
): Promise<API | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }
  if (input.description !== undefined) {
    fields.push(`description = $${paramIndex++}`);
    values.push(input.description);
  }
  if (input.slug !== undefined) {
    fields.push(`slug = $${paramIndex++}`);
    values.push(input.slug);
  }
  if (input.base_url !== undefined) {
    fields.push(`base_url = $${paramIndex++}`);
    values.push(input.base_url);
  }
  if (input.is_published !== undefined) {
    fields.push(`is_published = $${paramIndex++}`);
    values.push(input.is_published);
  }
  if (input.is_active !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(input.is_active);
  }
  if (input.category !== undefined) {
    fields.push(`category = $${paramIndex++}`);
    values.push(input.category);
  }
  if (input.tags !== undefined) {
    fields.push(`tags = $${paramIndex++}`);
    values.push(input.tags);
  }
  if (input.health_check_path !== undefined) {
    fields.push(`health_check_path = $${paramIndex++}`);
    values.push(input.health_check_path);
  }
  if (input.health_check_interval !== undefined) {
    fields.push(`health_check_interval = $${paramIndex++}`);
    values.push(input.health_check_interval);
  }

  if (fields.length === 0) {
    return findAPIById(id);
  }

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const query = `
    UPDATE apis
    SET ${fields.join(", ")}
    WHERE id = $${paramIndex} AND deleted_at IS NULL
    RETURNING id, name, description, slug, organization_id, owner_id, base_url,
              is_published, is_active, category, tags, health_check_path,
              health_check_interval, created_at, updated_at, deleted_at
  `;
  const result = await pool.query(query, values);
  return result.rows[0] ?? null;
}


/**
 * Soft-delete an API by ID.
 */
export async function softDeleteAPI(id: string): Promise<boolean> {
  const query = `
    UPDATE apis
    SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = $1 AND deleted_at IS NULL
  `;
  const result = await pool.query(query, [id]);
  return (result.rowCount ?? 0) > 0;
}


/**
 * Create a new API version.
 */
export async function createAPIVersion(
  input: CreateAPIVersionInput
): Promise<APIVersion> {
  const query = `
    INSERT INTO api_versions (api_id, version, description, is_default, openapi_spec)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, api_id, version, description, is_default, openapi_spec, created_at
  `;
  const values = [
    input.api_id,
    input.version,
    input.description ?? null,
    input.is_default ?? false,
    input.openapi_spec ?? null,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find an API version by ID.
 */
export async function findAPIVersionById(id: string): Promise<APIVersion | null> {
  const query = `
    SELECT id, api_id, version, description, is_default, openapi_spec, created_at
    FROM api_versions
    WHERE id = $1
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}


/**
 * Find all versions for an API.
 */
export async function findAPIVersions(apiId: string): Promise<APIVersion[]> {
  const query = `
    SELECT id, api_id, version, description, is_default, openapi_spec, created_at
    FROM api_versions
    WHERE api_id = $1
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [apiId]);
  return result.rows;
}


/**
 * Create a new API endpoint.
 */
export async function createAPIEndpoint(
  input: CreateAPIEndpointInput
): Promise<APIEndpoint> {
  const query = `
    INSERT INTO api_endpoints (api_id, version_id, path, method, description,
                               upstream_path, upstream_method)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, api_id, version_id, path, method, description,
              upstream_path, upstream_method, is_active, created_at
  `;
  const values = [
    input.api_id,
    input.version_id ?? null,
    input.path,
    input.method,
    input.description ?? null,
    input.upstream_path,
    input.upstream_method,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find all endpoints for an API.
 */
export async function findAPIEndpoints(apiId: string): Promise<APIEndpoint[]> {
  const query = `
    SELECT id, api_id, version_id, path, method, description,
           upstream_path, upstream_method, is_active, created_at
    FROM api_endpoints
    WHERE api_id = $1
    ORDER BY created_at DESC
  `;
  const result = await pool.query(query, [apiId]);
  return result.rows;
}
