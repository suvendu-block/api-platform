import { z } from "zod";

// Create Organization
export const createOrganizationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),

    slug: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/, {
      message: "Slug must contain only lowercase letters, numbers, and hyphens",
    }),
  }).strict(),
});

// Update Organization
export const updateOrganizationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),

    slug: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/, {
      message: "Slug must contain only lowercase letters, numbers, and hyphens",
    }).optional(),

    plan: z.string().trim().min(1).max(50).optional(),

    is_active: z.boolean().optional(),
  }).strict(),
});

// Organization ID parameter
export const organizationIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});
