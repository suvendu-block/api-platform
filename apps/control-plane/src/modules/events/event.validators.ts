import { z } from "zod";


export const publishEventSchema = z.object({
  body: z
    .object({
      type: z.string().trim().min(1).max(100),
      aggregate_type: z.string().trim().min(1).max(100).optional(),
      aggregate_id: z.string().uuid().optional(),
      organization_id: z.string().uuid().optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
      event_key: z.string().trim().min(1).max(255).optional(),
    })
    .strict(),
});


export const eventIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});


export const listEventsQuerySchema = z.object({
  query: z.object({
    status: z.enum(["pending", "processing", "processed", "dead_letter"]).optional(),
    type: z.string().trim().min(1).max(100).optional(),
    organization_id: z.string().uuid().optional(),
  }),
});


export const processEventsSchema = z.object({
  body: z
    .object({
      limit: z.number().int().min(1).max(500).optional(),
    })
    .strict()
    .optional(),
});
