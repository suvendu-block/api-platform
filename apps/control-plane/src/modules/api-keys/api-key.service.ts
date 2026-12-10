
import * as apiKeyRepository from "./api-key.repository.ts";
import { hashPassword, comparePassword } from "../../../../../packages/shared/src/utils/password.ts";
import type {
  APIKey,
  CreateAPIKeyInput,
  UpdateAPIKeyInput,
  APIKeyWithPlainText,
} from "./api-key.model.ts";

import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";
import crypto from "crypto";


/**
 * Generate a secure API key with prefix.
 */
export function generateAPIKey(
  prefix: string = "ak"
): { plainText: string; prefix: string; hash: string } {
  const randomPart = crypto.randomBytes(32).toString("hex");
  const plainText = `${prefix}_${randomPart}`;
  const keyPrefix = prefix;

  return {
    plainText,
    prefix: keyPrefix,
    hash: plainText,
  };
}


/**
 * Create a new API key for a user.
 */
export async function createAPIKey(
  input: CreateAPIKeyInput
): Promise<APIKeyWithPlainText> {

  const generated = generateAPIKey(input.key_prefix);
  const keyHash = await hashPassword(generated.hash);

  const apiKey = await apiKeyRepository.createAPIKey({
    ...input,
    key_prefix: generated.prefix,
    key_hash: keyHash,
  });

  return {
    ...apiKey,
    plain_text: generated.plainText,
  };
}


/**
 * Get all API keys for a user (without plain text).
 */
export async function listAPIKeysByUser(
  userId: string
): Promise<APIKey[]> {
  return apiKeyRepository.findAPIKeysByUser(userId);
}


/**
 * Get all API keys for an organization.
 */
export async function listAPIKeysByOrganization(
  organizationId: string
): Promise<APIKey[]> {
  return apiKeyRepository.findAPIKeysByOrganization(organizationId);
}


/**
 * Get an API key by ID.
 */
export async function getAPIKeyById(
  id: string
): Promise<APIKey> {

  const apiKey = await apiKeyRepository.findAPIKeyById(id);

  if (!apiKey) {
    throw new AppError("API key not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiKey;
}


/**
 * Update an API key.
 */
export async function updateAPIKey(
  id: string,
  input: UpdateAPIKeyInput
): Promise<APIKey> {

  const existingKey = await apiKeyRepository.findAPIKeyById(id);

  if (!existingKey) {
    throw new AppError("API key not found", HTTP_STATUS.NOT_FOUND);
  }

  const apiKey = await apiKeyRepository.updateAPIKey(id, input);

  if (!apiKey) {
    throw new AppError("API key update failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return apiKey;
}


/**
 * Validate an API key for a specific user.
 */
export async function validateAPIKeyForUser(
  userId: string,
  plainTextKey: string,
  options?: {
    requiredScope?: string;
    requiredEnvironment?: string;
    ipAddress?: string;
  }
): Promise<APIKey> {

  const keys = await apiKeyRepository.findAPIKeysByUser(userId);

  for (const key of keys) {
    const isValid = await comparePassword(key.key_hash, plainTextKey);

    if (isValid) {
      // Check if key is active
      if (!key.is_active) {
        throw new AppError("API key is deactivated", HTTP_STATUS.UNAUTHORIZED);
      }

      // Check expiration
      if (key.expires_at && new Date(key.expires_at) < new Date()) {
        throw new AppError("API key has expired", HTTP_STATUS.UNAUTHORIZED);
      }

      // Check required scope
      if (options?.requiredScope && !key.scopes.includes(options.requiredScope)) {
        throw new AppError("API key does not have required scope", HTTP_STATUS.FORBIDDEN);
      }

      // Check required environment
      if (options?.requiredEnvironment && !key.environments.includes(options.requiredEnvironment)) {
        throw new AppError("API key is not valid for this environment", HTTP_STATUS.FORBIDDEN);
      }

      // Check IP allowlist
      if (key.ip_allowlist && key.ip_allowlist.length > 0 && options?.ipAddress) {
        if (!key.ip_allowlist.includes(options.ipAddress)) {
          throw new AppError("IP address not allowed for this API key", HTTP_STATUS.FORBIDDEN);
        }
      }

      // Record usage
      await apiKeyRepository.recordAPIKeyUsage(key.id);

      return key;
    }
  }

  throw new AppError("Invalid API key", HTTP_STATUS.UNAUTHORIZED);
}


/**
 * Revoke (delete) an API key.
 */
export async function deleteAPIKey(
  id: string,
  userId: string
): Promise<void> {

  const existingKey = await apiKeyRepository.findAPIKeyById(id);

  if (!existingKey) {
    throw new AppError("API key not found", HTTP_STATUS.NOT_FOUND);
  }

  if (existingKey.user_id !== userId) {
    throw new AppError("Not authorized to delete this API key", HTTP_STATUS.FORBIDDEN);
  }

  const revoked = await apiKeyRepository.revokeAPIKey(id);

  if (!revoked) {
    throw new AppError("API key revocation failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
}
