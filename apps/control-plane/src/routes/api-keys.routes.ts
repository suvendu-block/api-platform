import { Router } from "express";
import * as apiKeyController from "../modules/api-keys/api-key.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// All API key routes require authentication
router.use(authenticate);

router.post("/", apiKeyController.createAPIKey);
router.get("/", apiKeyController.listAPIKeys);
router.get("/:id", apiKeyController.getAPIKeyById);
router.put("/:id", apiKeyController.updateAPIKey);
router.delete("/:id", apiKeyController.deleteAPIKey);

export default router;
