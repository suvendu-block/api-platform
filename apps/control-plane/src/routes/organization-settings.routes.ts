import { Router } from "express";
import * as orgSettingsController from "../modules/organization/organization-settings.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All organization settings routes require authentication
router.use(authenticate);

router.get("/", orgSettingsController.getOrganizationSettings);
router.post("/", orgSettingsController.upsertOrganizationSetting);
router.get("/:key", orgSettingsController.getOrganizationSetting);
router.delete("/:key", orgSettingsController.deleteOrganizationSetting);

export default router;
