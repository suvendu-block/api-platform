import { z } from "zod";


export const createNotificationSchema = z.object({
  body: z
    .object({
      type: z.string().trim().min(1).max(100).default("general"),
      title: z.string().trim().min(1).max(255),
      message: z.string().trim().min(1).max(5000),
      channel: z.enum(["in_app", "email"]).default("in_app"),
      organization_id: z.string().uuid().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    })
    .strict(),
});


export const notificationIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});


export const listNotificationsQuerySchema = z.object({
  query: z.object({
    unread: z.enum(["true", "false"]).optional(),
  }),
});
