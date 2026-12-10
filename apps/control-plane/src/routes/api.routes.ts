import { Router } from "express";
import * as apiController from "../modules/api/api.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

// Public
router.get("/published", apiController.listPublishedAPIs);

// Authenticated - API management
router.post("/", authenticate, apiController.registerAPI);
router.get("/:id", authenticate, apiController.getAPIById);
router.put("/:id", authenticate, apiController.updateAPI);
router.delete("/:id", authenticate, apiController.deleteAPI);

// Publish / Unpublish
router.post("/:id/publish", authenticate, apiController.publishAPI);
router.post("/:id/unpublish", authenticate, apiController.unpublishAPI);

// List by organization
router.get("/organization/:id", authenticate, apiController.listAPIsByOrganization);

// API Versions
router.post("/:id/versions", authenticate, apiController.createAPIVersion);
router.get("/:id/versions", authenticate, apiController.listAPIVersions);

// API Endpoints
router.post("/:id/endpoints", authenticate, apiController.createAPIEndpoint);
router.get("/:id/endpoints", authenticate, apiController.listAPIEndpoints);

// API Documentation
router.get("/:id/documentation", authenticate, apiController.getApiDocumentation);
router.get(
  "/:id/versions/:versionId/documentation",
  authenticate,
  apiController.getApiVersionDocumentation
);

export default router;
