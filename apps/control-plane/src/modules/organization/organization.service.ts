
import * as organizationRepository from "./organization.repository.ts";
import type {
  Organization,
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "./organization.model.ts";

import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Create a new organization.
 */
export async function createOrganization(
  input: CreateOrganizationInput
): Promise<Organization> {

  const existingOrg = await organizationRepository.findOrganizationBySlug(
    input.slug
  );

  if (existingOrg) {
    throw new AppError("Organization slug already taken", HTTP_STATUS.CONFLICT);
  }

  return organizationRepository.createOrganization(input);
}


/**
 * Get organization by ID.
 */
export async function getOrganizationById(
  id: string
): Promise<Organization> {

  const org = await organizationRepository.findOrganizationById(id);

  if (!org) {
    throw new AppError("Organization not found", HTTP_STATUS.NOT_FOUND);
  }

  return org;
}


/**
 * Update organization by ID.
 */
export async function updateOrganization(
  id: string,
  input: UpdateOrganizationInput
): Promise<Organization> {

  const existingOrg = await organizationRepository.findOrganizationById(id);

  if (!existingOrg) {
    throw new AppError("Organization not found", HTTP_STATUS.NOT_FOUND);
  }

  if (input.slug && input.slug !== existingOrg.slug) {
    const slugExists = await organizationRepository.findOrganizationBySlug(
      input.slug
    );

    if (slugExists) {
      throw new AppError("Organization slug already taken", HTTP_STATUS.CONFLICT);
    }
  }

  const org = await organizationRepository.updateOrganization(id, input);

  if (!org) {
    throw new AppError("Organization update failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return org;
}


/**
 * Delete (soft-delete) organization by ID.
 */
export async function deleteOrganization(id: string): Promise<boolean> {

  const existingOrg = await organizationRepository.findOrganizationById(id);

  if (!existingOrg) {
    throw new AppError("Organization not found", HTTP_STATUS.NOT_FOUND);
  }

  return organizationRepository.softDeleteOrganization(id);
}
