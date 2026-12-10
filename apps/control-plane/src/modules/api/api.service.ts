
import * as apiRepository from "./api.repository.ts";
import type {
  API,
  CreateAPIInput,
  UpdateAPIInput,
  APIVersion,
  CreateAPIVersionInput,
  APIEndpoint,
  CreateAPIEndpointInput,
} from "./api.model.ts";

import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Register a new API.
 */
export async function registerAPI(
  input: CreateAPIInput,
  ownerId: string
): Promise<API> {

  const existingAPI = await apiRepository.findAPIBySlug(input.slug);

  if (existingAPI) {
    throw new AppError("API slug already taken", HTTP_STATUS.CONFLICT);
  }

  return apiRepository.createAPI({
    ...input,
    owner_id: ownerId,
  });
}


/**
 * Get API by ID.
 */
export async function getAPIById(id: string): Promise<API> {

  const api = await apiRepository.findAPIById(id);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return api;
}


/**
 * List APIs by organization.
 */
export async function listAPIsByOrganization(
  organizationId: string
): Promise<API[]> {
  return apiRepository.findAPIsByOrganization(organizationId);
}


/**
 * List all published APIs.
 */
export async function listPublishedAPIs(): Promise<API[]> {
  return apiRepository.findPublishedAPIs();
}


/**
 * Update an API.
 */
export async function updateAPI(
  id: string,
  input: UpdateAPIInput,
  userId: string
): Promise<API> {

  const existingAPI = await apiRepository.findAPIById(id);

  if (!existingAPI) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  if (input.slug && input.slug !== existingAPI.slug) {
    const slugExists = await apiRepository.findAPIBySlug(input.slug);

    if (slugExists) {
      throw new AppError("API slug already taken", HTTP_STATUS.CONFLICT);
    }
  }

  const api = await apiRepository.updateAPI(id, input);

  if (!api) {
    throw new AppError("API update failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return api;
}


/**
 * Publish an API.
 */
export async function publishAPI(id: string): Promise<API> {

  const existingAPI = await apiRepository.findAPIById(id);

  if (!existingAPI) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  if (existingAPI.is_published) {
    throw new AppError("API is already published", HTTP_STATUS.BAD_REQUEST);
  }

  const api = await apiRepository.updateAPI(id, { is_published: true });

  if (!api) {
    throw new AppError("API publish failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return api;
}


/**
 * Unpublish an API.
 */
export async function unpublishAPI(id: string): Promise<API> {

  const existingAPI = await apiRepository.findAPIById(id);

  if (!existingAPI) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  if (!existingAPI.is_published) {
    throw new AppError("API is not published", HTTP_STATUS.BAD_REQUEST);
  }

  const api = await apiRepository.updateAPI(id, { is_published: false });

  if (!api) {
    throw new AppError("API unpublish failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return api;
}


/**
 * Delete (soft-delete) an API.
 */
export async function deleteAPI(id: string): Promise<boolean> {

  const existingAPI = await apiRepository.findAPIById(id);

  if (!existingAPI) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiRepository.softDeleteAPI(id);
}


/**
 * Create a new API version.
 */
export async function createAPIVersion(
  input: CreateAPIVersionInput
): Promise<APIVersion> {

  const api = await apiRepository.findAPIById(input.api_id);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  const existingVersion = await apiRepository.findAPIVersions(input.api_id);

  if (existingVersion.some((v) => v.version === input.version)) {
    throw new AppError("API version already exists", HTTP_STATUS.CONFLICT);
  }

  return apiRepository.createAPIVersion(input);
}


/**
 * List all versions for an API.
 */
export async function listAPIVersions(apiId: string): Promise<APIVersion[]> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiRepository.findAPIVersions(apiId);
}


/**
 * Create a new API endpoint.
 */
export async function createAPIEndpoint(
  input: CreateAPIEndpointInput
): Promise<APIEndpoint> {

  const api = await apiRepository.findAPIById(input.api_id);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  if (input.version_id) {
    const version = await apiRepository.findAPIVersionById(input.version_id);

    if (!version || version.api_id !== input.api_id) {
      throw new AppError("API version not found", HTTP_STATUS.NOT_FOUND);
    }
  }

  return apiRepository.createAPIEndpoint(input);
}


/**
 * List all endpoints for an API.
 */
export async function listAPIEndpoints(apiId: string): Promise<APIEndpoint[]> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiRepository.findAPIEndpoints(apiId);
}


/**
 * Get the OpenAPI spec for an API (default version).
 */
export async function getApiDocumentation(apiId: string): Promise<{
  api: API;
  version: APIVersion | null;
  spec: any | null;
}> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  const versions = await apiRepository.findAPIVersions(apiId);

  const defaultVersion = versions.find((v) => v.is_default);
  const version = defaultVersion ?? versions[0] ?? null;

  return {
    api,
    version,
    spec: version?.openapi_spec ?? null,
  };
}


/**
 * Get the OpenAPI spec for a specific API version.
 */
export async function getApiVersionDocumentation(
  apiId: string,
  versionId: string
): Promise<{
  api: API;
  version: APIVersion;
  spec: any | null;
}> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  const version = await apiRepository.findAPIVersionById(versionId);

  if (!version || version.api_id !== apiId) {
    throw new AppError("API version not found", HTTP_STATUS.NOT_FOUND);
  }

  return {
    api,
    version,
    spec: version.openapi_spec ?? null,
  };
}
