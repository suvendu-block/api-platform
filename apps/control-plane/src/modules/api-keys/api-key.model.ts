import pool from "../../../../../packages/database/src/connection.ts";

export interface APIKey {
  id: string;
  user_id: string;
  organization_id: string | null;
  name: string;
  key_prefix: string;
  key_hash: string;
  scopes: string[];
  environments: string[];
  ip_allowlist: string[];
  expires_at: Date | null;
  last_used_at: Date | null;
  usage_count: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  revoked_at: Date | null;
}

export interface CreateAPIKeyInput {
  user_id: string;
  organization_id?: string;
  name: string;
  key_prefix: string;
  key_hash?: string;
  scopes?: string[];
  environments?: string[];
  ip_allowlist?: string[];
  expires_at?: Date;
}

export interface UpdateAPIKeyInput {
  name?: string;
  scopes?: string[];
  environments?: string[];
  ip_allowlist?: string[];
  expires_at?: Date;
  is_active?: boolean;
}

export interface APIKeyWithPlainText extends APIKey {
  plain_text: string;
}
