import { Router } from "express";
import * as organizationController from "./organization.controller.js";
import { authenticate } from "../../middleware/authenticate.js";

const router = Router();

// All organization routes require authentication
router.post("/", authenticate, organizationController.createOrganization);
router.get("/:id", authenticate, organizationController.getOrganizationById);
router.put("/:id", authenticate, organizationController.updateOrganization);
router.delete("/:id", authenticate, organizationController.deleteOrganization);

export default router;
