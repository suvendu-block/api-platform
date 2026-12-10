import pool from "../../../../../packages/database/src/connection.ts";
import type {
  OrganizationSetting,
  UpsertOrganizationSettingInput,
} from "./organization-settings.model.ts";


/**
 * Upsert (create or update) an organization setting.
 */
export async function upsertOrganizationSetting(
  input: UpsertOrganizationSettingInput
): Promise<OrganizationSetting> {
  const query = `
    INSERT INTO organization_settings (organization_id, key, value)
    VALUES ($1, $2, $3)
    ON CONFLICT (organization_id, key)
    DO UPDATE SET value = $3, updated_at = NOW()
    RETURNING id, organization_id, key, value, created_at, updated_at
  `;
  const values = [input.organization_id, input.key, JSON.stringify(input.value)];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Get a setting value by organization ID and key.
 */
export async function getOrganizationSetting(
  organizationId: string,
  key: string
): Promise<OrganizationSetting | null> {
  const query = `
    SELECT id, organization_id, key, value, created_at, updated_at
    FROM organization_settings
    WHERE organization_id = $1 AND key = $2
    LIMIT 1
  `;
  const result = await pool.query(query, [organizationId, key]);
  return result.rows[0] ?? null;
}


/**
 * Get all settings for an organization.
 */
export async function getOrganizationSettings(
  organizationId: string
): Promise<OrganizationSetting[]> {
  const query = `
    SELECT id, organization_id, key, value, created_at, updated_at
    FROM organization_settings
    WHERE organization_id = $1
    ORDER BY key
  `;
  const result = await pool.query(query, [organizationId]);
  return result.rows;
}


/**
 * Delete a setting by organization ID and key.
 */
export async function deleteOrganizationSetting(
  organizationId: string,
  key: string
): Promise<boolean> {
  const query = `
    DELETE FROM organization_settings
    WHERE organization_id = $1 AND key = $2
  `;
  const result = await pool.query(query, [organizationId, key]);
  return (result.rowCount ?? 0) > 0;
}
