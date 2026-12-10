import pool from "../../config/database.ts";


export interface Organization {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  plan: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateOrganizationInput {
  name: string;
  slug: string;
  owner_id: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  slug?: string;
  plan?: string;
  is_active?: boolean;
}


/**
 * Create a new organization record.
 */
export async function createOrganization(
  input: CreateOrganizationInput
): Promise<Organization> {
  const query = `
    INSERT INTO organizations (name, slug, owner_id)
    VALUES ($1, $2, $3)
    RETURNING id, name, slug, owner_id, plan, is_active, created_at, updated_at, deleted_at
  `;
  const values = [input.name, input.slug, input.owner_id];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find an organization by its ID (excluding soft-deleted records).
 */
export async function findOrganizationById(
  id: string
): Promise<Organization | null> {
  const query = `
    SELECT id, name, slug, owner_id, plan, is_active, created_at, updated_at, deleted_at
    FROM organizations
    WHERE id = $1 AND deleted_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}


/**
 * Find an organization by its slug (excluding soft-deleted records).
 */
export async function findOrganizationBySlug(
  slug: string
): Promise<Organization | null> {
  const query = `
    SELECT id, name, slug, owner_id, plan, is_active, created_at, updated_at, deleted_at
    FROM organizations
    WHERE slug = $1 AND deleted_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [slug]);
  return result.rows[0] ?? null;
}


/**
 * Update an organization by ID.
 */
export async function updateOrganization(
  id: string,
  input: UpdateOrganizationInput
): Promise<Organization | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }
  if (input.slug !== undefined) {
    fields.push(`slug = $${paramIndex++}`);
    values.push(input.slug);
  }
  if (input.plan !== undefined) {
    fields.push(`plan = $${paramIndex++}`);
    values.push(input.plan);
  }
  if (input.is_active !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(input.is_active);
  }

  if (fields.length === 0) {
    return findOrganizationById(id);
  }

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const query = `
    UPDATE organizations
    SET ${fields.join(", ")}
    WHERE id = $${paramIndex} AND deleted_at IS NULL
    RETURNING id, name, slug, owner_id, plan, is_active, created_at, updated_at, deleted_at
  `;
  const result = await pool.query(query, values);
  return result.rows[0] ?? null;
}


/**
 * Soft-delete an organization by ID.
 */
export async function softDeleteOrganization(id: string): Promise<boolean> {
  const query = `
    UPDATE organizations
    SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = $1 AND deleted_at IS NULL
  `;
  const result = await pool.query(query, [id]);
  return (result.rowCount ?? 0) > 0;
}
