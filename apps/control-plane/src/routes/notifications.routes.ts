import { Router } from "express";
import * as notificationController from "../modules/notifications/notification.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

router.use(authenticate);

router.get("/", notificationController.listNotifications);
router.get("/unread-count", notificationController.getUnreadCount);
router.post("/", notificationController.createNotification);
router.patch("/read-all", notificationController.markAllNotificationsRead);
router.patch("/:id/read", notificationController.markNotificationRead);

export default router;
