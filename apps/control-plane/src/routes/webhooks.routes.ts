import { Router } from "express";
import * as webhookController from "../modules/webhooks/webhook.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

router.use(authenticate);

router.post("/", webhookController.createWebhook);
router.get("/", webhookController.listWebhooks);
router.get("/:id", webhookController.getWebhookById);
router.put("/:id", webhookController.updateWebhook);
router.delete("/:id", webhookController.deleteWebhook);
router.post("/:id/test", webhookController.testWebhook);
router.get("/:id/deliveries", webhookController.listWebhookDeliveries);
router.post("/:id/deliveries/:deliveryId/retry", webhookController.retryWebhookDelivery);

export default router;
