import type { Request, Response, NextFunction } from "express";
import { comparePassword } from "../../../../packages/shared/src/utils/password.ts";
import * as apiKeyRepository from "../modules/api-keys/api-key.repository.ts";
import { AppError } from "../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../packages/shared/src/constants/httpStatus.ts";


interface APIKeyAuthenticatedRequest extends Request {
  apiKey?: {
    id: string;
    user_id: string;
    organization_id: string | null;
    name: string;
    scopes: string[];
    environments: string[];
    ip_allowlist: string[];
  };
  user?: {
    id: string;
    email?: string;
    role?: string;
  };
}


/**
 * API Key authentication middleware.
 * Supports Authorization: Bearer <api_key> or X-API-Key: <api_key> headers.
 */
export function apiKeyAuth(
  options?: {
    requiredScope?: string;
    requiredEnvironment?: string;
  }
) {
  return async (
    req: APIKeyAuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      // Extract API key from headers
      const authHeader = req.headers.authorization;
      const apiKeyHeader = req.headers["x-api-key"];

      let apiKey: string | undefined;

      if (authHeader?.startsWith("Bearer ")) {
        apiKey = authHeader.substring(7);
      } else if (apiKeyHeader) {
        apiKey = apiKeyHeader as string;
      }

      if (!apiKey) {
        return res.status(401).json({
          success: false,
          message: "API key required",
        });
      }

      // Extract prefix from the key (format: prefix_randomPart)
      const parts = apiKey.split("_");
      if (parts.length < 2) {
        return res.status(401).json({
          success: false,
          message: "Invalid API key format",
        });
      }

      const keyPrefix = parts[0]!;

      // Find candidate keys by prefix
      const candidateKeys = await apiKeyRepository.findAPIKeysByPrefix(
        keyPrefix
      );

      // Compare each candidate's hash against the provided key
      let matchedKey: typeof candidateKeys[number] | undefined;

      for (const key of candidateKeys) {
        const isValid = await comparePassword(key.key_hash, apiKey);

        if (isValid) {
          matchedKey = key;
          break;
        }
      }

      if (!matchedKey) {
        return res.status(401).json({
          success: false,
          message: "Invalid API key",
        });
      }

      // Check if key is active
      if (!matchedKey.is_active) {
        return res.status(401).json({
          success: false,
          message: "API key is deactivated",
        });
      }

      // Check expiration
      if (
        matchedKey.expires_at &&
        new Date(matchedKey.expires_at) < new Date()
      ) {
        return res.status(401).json({
          success: false,
          message: "API key has expired",
        });
      }

      // Check required scope
      if (
        options?.requiredScope &&
        !matchedKey.scopes.includes(options.requiredScope)
      ) {
        return res.status(403).json({
          success: false,
          message: "API key does not have required scope",
        });
      }

      // Check required environment
      if (
        options?.requiredEnvironment &&
        !matchedKey.environments.includes(options.requiredEnvironment)
      ) {
        return res.status(403).json({
          success: false,
          message: "API key is not valid for this environment",
        });
      }

      // Check IP allowlist
      const clientIp = req.ip ?? req.socket?.remoteAddress ?? undefined;
      if (
        matchedKey.ip_allowlist &&
        matchedKey.ip_allowlist.length > 0 &&
        clientIp
      ) {
        if (!matchedKey.ip_allowlist.includes(clientIp)) {
          return res.status(403).json({
            success: false,
            message: "IP address not allowed for this API key",
          });
        }
      }

      // Attach key and user info to request
      req.apiKey = {
        id: matchedKey.id,
        user_id: matchedKey.user_id,
        organization_id: matchedKey.organization_id,
        name: matchedKey.name,
        scopes: matchedKey.scopes,
        environments: matchedKey.environments,
        ip_allowlist: matchedKey.ip_allowlist,
      };

      req.user = {
        id: matchedKey.user_id,
      };

      // Record usage
      await apiKeyRepository.recordAPIKeyUsage(matchedKey.id).catch(() => {
        // Ignore errors from usage recording
      });

      next();
    } catch {
      return res.status(500).json({
        success: false,
        message: "API key authentication failed",
      });
    }
  };
}
