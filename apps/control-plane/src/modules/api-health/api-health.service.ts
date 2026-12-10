
import * as apiHealthRepository from "./api-health.repository.ts";
import * as apiRepository from "../api/api.repository.ts";
import type { ApiHealth } from "./api-health.model.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Check the health of an API by hitting its health_check_path.
 */
export async function checkApiHealth(
  apiId: string
): Promise<ApiHealth> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  const startTime = Date.now();
  let status = "healthy";
  let responseTime: number | null = null;
  let statusCode: number | null = null;
  let errorMessage: string | null = null;

  try {
    const healthUrl = `${api.base_url}${api.health_check_path}`;

    const response = await fetch(healthUrl, {
      method: "GET",
      signal: AbortSignal.timeout(10000),
    });

    responseTime = Date.now() - startTime;
    statusCode = response.status;

    if (!response.ok) {
      status = "unhealthy";
      errorMessage = `Health check returned ${response.status}`;
    }
  } catch (error) {
    status = "unhealthy";
    responseTime = Date.now() - startTime;
    errorMessage = error instanceof Error ? error.message : "Health check failed";
  }

  return apiHealthRepository.createApiHealthRecord({
    api_id: apiId,
    status,
    response_time: responseTime,
    status_code: statusCode,
    error_message: errorMessage,
  });
}


/**
 * Get the latest health status for an API.
 */
export async function getApiHealthStatus(
  apiId: string
): Promise<ApiHealth | null> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiHealthRepository.getLatestApiHealth(apiId);
}


/**
 * Get health check history for an API.
 */
export async function getApiHealthHistory(
  apiId: string,
  limit?: number
): Promise<ApiHealth[]> {

  const api = await apiRepository.findAPIById(apiId);

  if (!api) {
    throw new AppError("API not found", HTTP_STATUS.NOT_FOUND);
  }

  return apiHealthRepository.getApiHealthHistory(apiId, limit);
}
