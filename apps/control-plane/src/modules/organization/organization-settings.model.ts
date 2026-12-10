import pool from "../../../../../packages/database/src/connection.ts";

export interface OrganizationSetting {
  id: string;
  organization_id: string;
  key: string;
  value: any;
  created_at: Date;
  updated_at: Date;
}

export interface UpsertOrganizationSettingInput {
  organization_id: string;
  key: string;
  value: any;
}
