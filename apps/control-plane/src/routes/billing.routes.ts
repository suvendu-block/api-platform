import { Router } from "express";
import * as billingController from "../modules/billing/billing.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// Public payment-provider webhook (HMAC-verified, raw body required).
router.post("/webhook", billingController.paymentWebhook);

router.use(authenticate);

router.get("/plans", billingController.listPlans);
router.post("/subscriptions", billingController.createSubscription);
router.get(
  "/subscriptions/organization/:organizationId",
  billingController.getSubscriptionByOrganization
);
router.post("/subscriptions/:id/cancel", billingController.cancelSubscription);
router.post("/invoices/generate", billingController.generateInvoice);
router.get(
  "/invoices/organization/:organizationId",
  billingController.listInvoicesByOrganization
);
router.post("/invoices/:id/pay", billingController.payInvoice);

export default router;
