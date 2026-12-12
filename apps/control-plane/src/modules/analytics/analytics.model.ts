export interface UsageRecord {
  id: string;
  user_id: string | null;
  organization_id: string | null;
  api_key_id: string | null;
  api_id: string | null;
  method: string;
  path: string;
  endpoint: string;
  status_code: number;
  latency_ms: number;
  request_bytes: number;
  response_bytes: number;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
}

export interface CreateUsageRecordInput {
  user_id?: string | null;
  organization_id?: string | null;
  api_key_id?: string | null;
  api_id?: string | null;
  method: string;
  path: string;
  endpoint: string;
  status_code: number;
  latency_ms: number;
  request_bytes?: number;
  response_bytes?: number;
  ip_address?: string | null;
  user_agent?: string | null;
}

export interface AnalyticsFilters {
  userId: string;
  organization_id?: string;
  api_key_id?: string;
  api_id?: string;
  from?: string;
  to?: string;
}

export type GroupBy = "api_key" | "endpoint" | "api" | "status" | "day" | "organization" | "user";

export type Granularity = "hour" | "day";
