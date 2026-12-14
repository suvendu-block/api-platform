import { Router } from "express";
import * as eventController from "../modules/events/event.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";

const router = Router();

router.use(authenticate);

router.post("/", eventController.publishEvent);
router.get("/", eventController.listEvents);
router.get("/stats", eventController.getEventStats);
router.get("/scheduled-jobs", eventController.listScheduledJobs);
router.post("/process", eventController.processEvents);
router.get("/:id", eventController.getEventById);
router.post("/:id/retry", eventController.retryEvent);

export default router;
