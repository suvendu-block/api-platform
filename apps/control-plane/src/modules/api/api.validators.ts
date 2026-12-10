import { z } from "zod";

// Register API
export const registerAPISchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(255),

    description: z.string().trim().max(1000).optional(),

    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/, {
      message: "Slug must contain only lowercase letters, numbers, and hyphens",
    }),

    organization_id: z.string().uuid(),

    base_url: z.string().url(),

    category: z.string().trim().min(1).max(100).optional(),

    tags: z.array(z.string().trim().min(1).max(50)).optional(),

    health_check_path: z.string().trim().min(1).max(200).optional(),

    health_check_interval: z.number().int().min(10).max(86400).optional(),
  }).strict(),
});

// Update API
export const updateAPISchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(255).optional(),

    description: z.string().trim().max(1000).optional(),

    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/, {
      message: "Slug must contain only lowercase letters, numbers, and hyphens",
    }).optional(),

    base_url: z.string().url().optional(),

    is_published: z.boolean().optional(),

    is_active: z.boolean().optional(),

    category: z.string().trim().min(1).max(100).optional(),

    tags: z.array(z.string().trim().min(1).max(50)).optional(),

    health_check_path: z.string().trim().min(1).max(200).optional(),

    health_check_interval: z.number().int().min(10).max(86400).optional(),
  }).strict(),
});

// API ID parameter
export const apiIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

// Create API Version
export const createAPIVersionSchema = z.object({
  body: z.object({
    version: z.string().trim().min(1).max(50),

    description: z.string().trim().max(1000).optional(),

    is_default: z.boolean().optional(),

    openapi_spec: z.any().optional(),
  }).strict(),
});

// Version ID parameter
export const versionIdSchema = z.object({
  params: z.object({
    versionId: z.string().uuid(),
  }),
});

// Create API Endpoint
export const createAPIEndpointSchema = z.object({
  body: z.object({
    version_id: z.string().uuid().optional(),

    path: z.string().trim().min(1).max(500),

    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),

    description: z.string().trim().max(1000).optional(),

    upstream_path: z.string().trim().min(1).max(500),

    upstream_method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  }).strict(),
});
