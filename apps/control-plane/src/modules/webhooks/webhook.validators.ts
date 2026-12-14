import { z } from "zod";


export const createWebhookSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      url: z.string().url().max(1000),
      description: z.string().trim().max(1000).optional(),
      events: z.array(z.string().trim().min(1).max(100)).min(1).default(["*"]),
      organization_id: z.string().uuid().optional(),
      is_active: z.boolean().optional(),
    })
    .strict(),
});


export const updateWebhookSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      url: z.string().url().max(1000).optional(),
      description: z.string().trim().max(1000).optional(),
      events: z.array(z.string().trim().min(1).max(100)).min(1).optional(),
      is_active: z.boolean().optional(),
    })
    .strict(),
});


export const webhookIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});


export const deliveryIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
    deliveryId: z.string().uuid(),
  }),
});
