
import * as organizationSettingsRepository from "./organization-settings.repository.ts";
import type {
  OrganizationSetting,
  UpsertOrganizationSettingInput,
} from "./organization-settings.model.ts";

import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Upsert an organization setting.
 */
export async function upsertOrganizationSetting(
  input: UpsertOrganizationSettingInput
): Promise<OrganizationSetting> {

  const orgSetting = await organizationSettingsRepository.upsertOrganizationSetting(
    input
  );

  return orgSetting;
}


/**
 * Get a setting value by organization ID and key.
 */
export async function getOrganizationSetting(
  organizationId: string,
  key: string
): Promise<OrganizationSetting | null> {

  return organizationSettingsRepository.getOrganizationSetting(
    organizationId,
    key
  );
}


/**
 * Get all settings for an organization.
 */
export async function getOrganizationSettings(
  organizationId: string
): Promise<OrganizationSetting[]> {

  return organizationSettingsRepository.getOrganizationSettings(organizationId);
}


/**
 * Delete a setting by organization ID and key.
 */
export async function deleteOrganizationSetting(
  organizationId: string,
  key: string
): Promise<boolean> {

  const existing = await organizationSettingsRepository.getOrganizationSetting(
    organizationId,
    key
  );

  if (!existing) {
    throw new AppError("Setting not found", HTTP_STATUS.NOT_FOUND);
  }

  return organizationSettingsRepository.deleteOrganizationSetting(
    organizationId,
    key
  );
}
