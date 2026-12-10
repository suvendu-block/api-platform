import { z } from "zod";

// Health check query parameters
export const apiHealthQuerySchema = z.object({
  query: z.object({
    limit: z.coerce.number().int().min(1).max(1000).default(50).optional(),
  }).strict(),
});
