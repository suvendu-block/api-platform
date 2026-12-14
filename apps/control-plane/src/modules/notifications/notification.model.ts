export interface Notification {
  id: string;
  user_id: string;
  organization_id: string | null;
  type: string;
  title: string;
  message: string;
  channel: "in_app" | "email";
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: Date;
  read_at: Date | null;
}

export interface CreateNotificationInput {
  user_id: string;
  organization_id?: string | null;
  type: string;
  title: string;
  message: string;
  channel?: "in_app" | "email";
  metadata?: Record<string, unknown>;
}
