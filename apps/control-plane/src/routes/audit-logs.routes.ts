import { Router } from "express";
import * as auditLogController from "../modules/audit-logs/audit-log.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All audit log routes require authentication
router.get("/", authenticate, auditLogController.getAuditLogs);
router.get("/:id", authenticate, auditLogController.getAuditLogById);

export default router;
