import { z } from "zod";

// Create API Key
export const createAPIKeySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(255),

    organization_id: z.string().uuid().optional(),

    scopes: z.array(z.string().trim().min(1).max(50)).default(["read"]),

    environments: z.array(z.enum(["development", "production", "stating"])).default(["development"]),

    ip_allowlist: z.array(z.string().regex(/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/)).optional(),

    expires_at: z.string().datetime().optional(),
  }).strict(),
});

// Update API Key
export const updateAPIKeySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(255).optional(),

    scopes: z.array(z.string().trim().min(1).max(50)).optional(),

    environments: z.array(z.enum(["development", "production", "stating"])).optional(),

    ip_allowlist: z.array(z.string().regex(/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/)).optional(),

    expires_at: z.string().datetime().optional(),

    is_active: z.boolean().optional(),
  }).strict(),
});

// API Key ID parameter
export const apiKeyIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});
