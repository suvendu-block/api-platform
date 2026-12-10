import pool from "../../../../../packages/database/src/connection.ts";

export interface AuditLog {
  id: string;
  user_id: string | null;
  organization_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: any | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
}

export interface CreateAuditLogInput {
  user_id?: string | null;
  organization_id?: string | null;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  details?: any;
  ip_address?: string | null;
  user_agent?: string | null;
}
