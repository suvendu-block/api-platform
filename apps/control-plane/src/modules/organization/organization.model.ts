import pool from "../../../../../packages/database/src/connection.ts";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  plan: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateOrganizationInput {
  name: string;
  slug: string;
  owner_id: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  slug?: string;
  plan?: string;
  is_active?: boolean;
}
