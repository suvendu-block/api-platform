import { z } from "zod";


export const createSubscriptionSchema = z.object({
  body: z
    .object({
      organization_id: z.string().uuid(),
      plan_code: z.string().trim().min(1).max(50),
    })
    .strict(),
});


export const organizationIdParamSchema = z.object({
  params: z.object({
    organizationId: z.string().uuid(),
  }),
});


export const subscriptionIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});


export const invoiceIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});


export const cancelSubscriptionSchema = z.object({
  body: z
    .object({
      at_period_end: z.boolean().optional(),
    })
    .strict()
    .optional(),
});


export const generateInvoiceSchema = z.object({
  body: z
    .object({
      subscription_id: z.string().uuid(),
      period_start: z.string().datetime().optional(),
      period_end: z.string().datetime().optional(),
    })
    .strict(),
});


export const payInvoiceSchema = z.object({
  body: z
    .object({
      provider: z.string().trim().min(1).max(50).optional(),
    })
    .strict()
    .optional(),
});
