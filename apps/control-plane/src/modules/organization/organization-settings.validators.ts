import { z } from "zod";

// Upsert organization setting
export const upsertOrganizationSettingSchema = z.object({
  body: z.object({
    key: z.string().trim().min(1).max(100),

    value: z.any(),
  }).strict(),
});

// Setting key parameter
export const settingKeySchema = z.object({
  params: z.object({
    key: z.string().trim().min(1).max(100),
  }),
});
