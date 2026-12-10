import pool from "../../../../../packages/database/src/connection.ts";

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  is_active: boolean;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password_hash: string;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  password_hash?: string;
  is_active?: boolean;
  email_verified_at?: Date | null;
}
