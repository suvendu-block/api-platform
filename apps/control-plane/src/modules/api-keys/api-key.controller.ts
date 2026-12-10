
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as apiKeyService from "./api-key.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import {
  createAPIKeySchema,
  updateAPIKeySchema,
  apiKeyIdSchema,
} from "./api-key.validators.ts";

// Validate request against a Zod schema; returns false and sends 400 if invalid
function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

// Create API Key
export async function createAPIKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createAPIKeySchema, { body: req.body }, res)) return;

    const apiKey = await apiKeyService.createAPIKey({
      user_id: req.user!.id,
      organization_id: req.body.organization_id,
      name: req.body.name,
      key_prefix: "ak",
      scopes: req.body.scopes,
      environments: req.body.environments,
      ip_allowlist: req.body.ip_allowlist,
      expires_at: req.body.expires_at ? new Date(req.body.expires_at) : undefined,
    });

    // Return the plain text key only once
    return res.status(201).json({
      success: true,
      message: "API key created successfully",
      data: {
        id: apiKey.id,
        name: apiKey.name,
        key_prefix: apiKey.key_prefix,
        plain_text: apiKey.plain_text,
        scopes: apiKey.scopes,
        environments: apiKey.environments,
        expires_at: apiKey.expires_at,
        created_at: apiKey.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

// List API Keys for the authenticated user
export async function listAPIKeys(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const apiKeys = await apiKeyService.listAPIKeysByUser(req.user!.id);

    return res.status(200).json({
      success: true,
      message: "API keys fetched successfully",
      data: apiKeys.map((key) => ({
        id: key.id,
        name: key.name,
        key_prefix: key.key_prefix,
        scopes: key.scopes,
        environments: key.environments,
        ip_allowlist: key.ip_allowlist,
        expires_at: key.expires_at,
        last_used_at: key.last_used_at,
        usage_count: key.usage_count,
        is_active: key.is_active,
        created_at: key.created_at,
      })),
    });
  } catch (error) {
    next(error);
  }
}

// Get API Key by ID
export async function getAPIKeyById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiKeyIdSchema, { params: req.params }, res)) return;

    const apiKey = await apiKeyService.getAPIKeyById(req.params.id as string);

    if (apiKey.user_id !== req.user!.id) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to view this API key",
      });
    }

    return res.status(200).json({
      success: true,
      message: "API key fetched successfully",
      data: {
        id: apiKey.id,
        name: apiKey.name,
        key_prefix: apiKey.key_prefix,
        scopes: apiKey.scopes,
        environments: apiKey.environments,
        ip_allowlist: apiKey.ip_allowlist,
        expires_at: apiKey.expires_at,
        last_used_at: apiKey.last_used_at,
        usage_count: apiKey.usage_count,
        is_active: apiKey.is_active,
        created_at: apiKey.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

// Update API Key
export async function updateAPIKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiKeyIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(updateAPIKeySchema, { body: req.body }, res)) return;

    const existingKey = await apiKeyService.getAPIKeyById(req.params.id as string);

    if (existingKey.user_id !== req.user!.id) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this API key",
      });
    }

    const apiKey = await apiKeyService.updateAPIKey(req.params.id as string, {
      name: req.body.name,
      scopes: req.body.scopes,
      environments: req.body.environments,
      ip_allowlist: req.body.ip_allowlist,
      expires_at: req.body.expires_at ? new Date(req.body.expires_at) : undefined,
      is_active: req.body.is_active,
    });

    return res.status(200).json({
      success: true,
      message: "API key updated successfully",
      data: {
        id: apiKey.id,
        name: apiKey.name,
        key_prefix: apiKey.key_prefix,
        scopes: apiKey.scopes,
        environments: apiKey.environments,
        ip_allowlist: apiKey.ip_allowlist,
        expires_at: apiKey.expires_at,
        is_active: apiKey.is_active,
        updated_at: apiKey.updated_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

// Delete (revoke) API Key
export async function deleteAPIKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiKeyIdSchema, { params: req.params }, res)) return;

    await apiKeyService.deleteAPIKey(req.params.id as string, req.user!.id);

    return res.status(200).json({
      success: true,
      message: "API key revoked successfully",
    });
  } catch (error) {
    next(error);
  }
}
