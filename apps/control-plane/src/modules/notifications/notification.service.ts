import * as notificationRepository from "./notification.repository.ts";
import type { CreateNotificationInput, Notification } from "./notification.model.ts";
import { logger } from "../../../../../packages/logger/src/logger.ts";


export async function createNotification(
  input: CreateNotificationInput
): Promise<Notification> {
  const notification = await notificationRepository.createNotification(input);

  if (notification.channel === "email") {
    // Simulated email provider: recorded as a notification row and logged.
    // Wire a real SMTP/SES sender here via EMAIL_PROVIDER env configuration.
    logger.info(
      `Email notification queued for user ${notification.user_id}: ${notification.title}`
    );
  }

  return notification;
}

/**
 * Internal helper used by events/webhooks/billing flows.
 */
export async function notifyUser(
  userId: string,
  input: Omit<CreateNotificationInput, "user_id">
): Promise<Notification | null> {
  try {
    return await createNotification({ ...input, user_id: userId });
  } catch {
    return null;
  }
}


export async function listNotifications(
  userId: string,
  unreadOnly = false
): Promise<Notification[]> {
  return notificationRepository.findNotificationsByUser(userId, { unreadOnly });
}


export async function getUnreadCount(userId: string): Promise<number> {
  return notificationRepository.countUnreadNotifications(userId);
}


export async function markRead(
  id: string,
  userId: string
): Promise<Notification | null> {
  return notificationRepository.markNotificationRead(id, userId);
}


export async function markAllRead(userId: string): Promise<number> {
  return notificationRepository.markAllNotificationsRead(userId);
}
