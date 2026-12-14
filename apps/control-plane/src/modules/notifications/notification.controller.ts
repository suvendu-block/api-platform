import type { Response, NextFunction } from "express";
import { z } from "zod";
import * as notificationService from "./notification.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import {
  createNotificationSchema,
  listNotificationsQuerySchema,
  notificationIdSchema,
} from "./notification.validators.ts";


function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

function serialize(notification: any) {
  return {
    id: notification.id,
    user_id: notification.user_id,
    organization_id: notification.organization_id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    channel: notification.channel,
    is_read: notification.is_read,
    metadata: notification.metadata,
    created_at: notification.created_at,
    read_at: notification.read_at,
  };
}

// GET /notifications?unread=true|false
export async function listNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(listNotificationsQuerySchema, { query: req.query }, res)) return;
    const unreadOnly = req.query.unread === "true";
    const notifications = await notificationService.listNotifications(req.user!.id, unreadOnly);
    return res.status(200).json({
      success: true,
      message: "Notifications fetched successfully",
      data: notifications.map(serialize),
    });
  } catch (error) {
    next(error);
  }
}

// GET /notifications/unread-count
export async function getUnreadCount(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const count = await notificationService.getUnreadCount(req.user!.id);
    return res.status(200).json({
      success: true,
      message: "Unread notification count fetched successfully",
      data: { unread_count: count },
    });
  } catch (error) {
    next(error);
  }
}

// POST /notifications
export async function createNotification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createNotificationSchema, { body: req.body }, res)) return;
    const notification = await notificationService.createNotification({
      user_id: req.user!.id,
      organization_id: req.body.organization_id ?? null,
      type: req.body.type,
      title: req.body.title,
      message: req.body.message,
      channel: req.body.channel,
      metadata: req.body.metadata ?? {},
    });
    return res.status(201).json({
      success: true,
      message: "Notification created successfully",
      data: serialize(notification),
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /notifications/:id/read
export async function markNotificationRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(notificationIdSchema, { params: req.params }, res)) return;
    const notification = await notificationService.markRead(req.params.id as string, req.user!.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: serialize(notification),
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /notifications/read-all
export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const updated = await notificationService.markAllRead(req.user!.id);
    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: { updated_count: updated },
    });
  } catch (error) {
    next(error);
  }
}
