export type EventStatus = "pending" | "processing" | "processed" | "dead_letter";

export interface DomainEvent {
  id: string;
  type: string;
  aggregate_type: string | null;
  aggregate_id: string | null;
  user_id: string | null;
  organization_id: string | null;
  payload: Record<string, unknown>;
  status: EventStatus;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  event_key: string | null;
  created_at: Date;
  updated_at: Date;
  processed_at: Date | null;
}

export interface PublishEventInput {
  type: string;
  aggregate_type?: string | null;
  aggregate_id?: string | null;
  user_id?: string | null;
  organization_id?: string | null;
  payload?: Record<string, unknown>;
  event_key?: string | null;
  max_attempts?: number;
}

export interface EventDelivery {
  id: string;
  event_id: string;
  consumer: string;
  status: string;
  error: string | null;
  attempts: number;
  created_at: Date;
}

export interface ScheduledJobRun {
  id: string;
  job_name: string;
  status: string;
  details: Record<string, unknown> | null;
  error: string | null;
  started_at: Date;
  finished_at: Date | null;
}

export interface ProcessEventsResult {
  processed: number;
  failed: number;
  dead_lettered: number;
  skipped: number;
}
