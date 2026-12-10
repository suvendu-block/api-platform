import pool from "../../../../../packages/database/src/connection.ts";

export interface ApiHealth {
  id: string;
  api_id: string;
  status: string;
  response_time: number | null;
  status_code: number | null;
  error_message: string | null;
  checked_at: Date;
}

export interface CheckApiHealthInput {
  api_id: string;
}
