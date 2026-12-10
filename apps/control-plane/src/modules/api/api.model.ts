import pool from "../../../../../packages/database/src/connection.ts";

export interface API {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  organization_id: string;
  owner_id: string;
  base_url: string;
  is_published: boolean;
  is_active: boolean;
  category: string | null;
  tags: string[] | null;
  health_check_path: string;
  health_check_interval: number;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateAPIInput {
  name: string;
  description?: string;
  slug: string;
  organization_id: string;
  owner_id: string;
  base_url: string;
  category?: string;
  tags?: string[];
  health_check_path?: string;
  health_check_interval?: number;
}

export interface UpdateAPIInput {
  name?: string;
  description?: string;
  slug?: string;
  base_url?: string;
  is_published?: boolean;
  is_active?: boolean;
  category?: string;
  tags?: string[];
  health_check_path?: string;
  health_check_interval?: number;
}

export interface APIVersion {
  id: string;
  api_id: string;
  version: string;
  description: string | null;
  is_default: boolean;
  openapi_spec: any | null;
  created_at: Date;
}

export interface CreateAPIVersionInput {
  api_id: string;
  version: string;
  description?: string;
  is_default?: boolean;
  openapi_spec?: any;
}

export interface APIEndpoint {
  id: string;
  api_id: string;
  version_id: string | null;
  path: string;
  method: string;
  description: string | null;
  upstream_path: string;
  upstream_method: string;
  is_active: boolean;
  created_at: Date;
}

export interface CreateAPIEndpointInput {
  api_id: string;
  version_id?: string;
  path: string;
  method: string;
  description?: string;
  upstream_path: string;
  upstream_method: string;
}
