import { z } from "zod";

const dateOrDateTime = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/,
    "Must be a date (YYYY-MM-DD) or ISO datetime"
  );

const baseQuery = {
  from: dateOrDateTime.optional(),
  to: dateOrDateTime.optional(),
  organization_id: z.string().uuid().optional(),
  api_key_id: z.string().uuid().optional(),
  api_id: z.string().uuid().optional(),
};

export const overviewQuerySchema = z.object({
  query: z.object(baseQuery),
});

export const groupedUsageQuerySchema = z.object({
  query: z.object({
    ...baseQuery,
    group_by: z
      .enum(["api_key", "endpoint", "api", "status", "day", "organization", "user"])
      .default("endpoint"),
  }),
});

export const historyQuerySchema = z.object({
  query: z.object({
    ...baseQuery,
    granularity: z.enum(["hour", "day"]).default("day"),
  }),
});

export const aggregateBodySchema = z.object({
  body: z
    .object({
      from: dateOrDateTime.optional(),
      to: dateOrDateTime.optional(),
    })
    .strict(),
});
