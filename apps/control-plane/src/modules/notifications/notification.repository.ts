import pool from "../../../../../packages/database/src/connection.ts";
import type { CreateNotificationInput, Notification } from "./notification.model.ts";


export async function createNotification(
  input: CreateNotificationInput
): Promise<Notification> {
  const query = `
    INSERT INTO notifications (user_id, organization_id, type, title, message, channel, metadata)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, user_id, organization_id, type, title, message, channel,
              is_read, metadata, created_at, read_at
  `;
  const result = await pool.query(query, [
    input.user_id,
    input.organization_id ?? null,
    input.type,
    input.title,
    input.message,
    input.channel ?? "in_app",
    input.metadata ?? {},
  ]);
  return result.rows[0];
}


export async function findNotificationsByUser(
  userId: string,
  options: { unreadOnly?: boolean; limit?: number } = {}
): Promise<Notification[]> {
  const limit = options.limit ?? 100;
  const query = options.unreadOnly
    ? `
      SELECT id, user_id, organization_id, type, title, message, channel,
             is_read, metadata, created_at, read_at
      FROM notifications
      WHERE user_id = $1 AND is_read = FALSE
      ORDER BY created_at DESC
      LIMIT $2
    `
    : `
      SELECT id, user_id, organization_id, type, title, message, channel,
             is_read, metadata, created_at, read_at
      FROM notifications
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2
    `;
  const result = await pool.query(query, [userId, limit]);
  return result.rows;
}


export async function findNotificationById(
  id: string,
  userId: string
): Promise<Notification | null> {
  const query = `
    SELECT id, user_id, organization_id, type, title, message, channel,
           is_read, metadata, created_at, read_at
    FROM notifications
    WHERE id = $1 AND user_id = $2
    LIMIT 1
  `;
  const result = await pool.query(query, [id, userId]);
  return result.rows[0] ?? null;
}


export async function markNotificationRead(
  id: string,
  userId: string
): Promise<Notification | null> {
  const query = `
    UPDATE notifications
    SET is_read = TRUE, read_at = NOW()
    WHERE id = $1 AND user_id = $2
    RETURNING id, user_id, organization_id, type, title, message, channel,
              is_read, metadata, created_at, read_at
  `;
  const result = await pool.query(query, [id, userId]);
  return result.rows[0] ?? null;
}


export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await pool.query(
    `UPDATE notifications SET is_read = TRUE, read_at = NOW()
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return result.rowCount ?? 0;
}


export async function countUnreadNotifications(userId: string): Promise<number> {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return result.rows[0].count;
}
