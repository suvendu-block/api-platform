import { z } from "zod";

// Audit log query parameters
export const auditLogQuerySchema = z.object({
  query: z.object({
    user_id: z.string().uuid().optional(),
    organization_id: z.string().uuid().optional(),
    action: z.string().min(1).optional(),
    resource_type: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(100).optional(),
    offset: z.coerce.number().int().min(0).default(0).optional(),
  }).strict(),
});

// Audit log ID parameter
export const auditLogIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});
