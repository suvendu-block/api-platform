import { Router } from "express";
import * as organizationController from "../modules/organization/organization.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All organization routes require authentication
router.post("/", authenticate, organizationController.createOrganization);
router.get("/:id", authenticate, organizationController.getOrganizationById);
router.put("/:id", authenticate, organizationController.updateOrganization);
router.delete("/:id", authenticate, organizationController.deleteOrganization);

export default router;
