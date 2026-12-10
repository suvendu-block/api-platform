
import * as auditLogRepository from "./audit-log.repository.ts";
import type { AuditLog, CreateAuditLogInput } from "./audit-log.model.ts";

import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Create an audit log entry.
 */
export async function logAuditEvent(
  input: CreateAuditLogInput
): Promise<AuditLog> {
  return auditLogRepository.createAuditLog(input);
}


/**
 * Get audit logs with filtering.
 */
export async function getAuditLogs(options: {
  userId?: string;
  organizationId?: string;
  action?: string;
  resourceType?: string;
  limit?: number;
  offset?: number;
}): Promise<AuditLog[]> {
  return auditLogRepository.findAuditLogs(options);
}


/**
 * Get audit log count for an organization.
 */
export async function getAuditLogCount(
  organizationId: string
): Promise<number> {
  const logs = await auditLogRepository.findAuditLogs({
    organizationId,
    limit: 10000,
    offset: 0,
  });
  return logs.length;
}
