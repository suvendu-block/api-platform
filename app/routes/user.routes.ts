import { Router } from "express";
import * as userController from "../module/user/user.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { ROLES } from "../../packages/shared/constants/role.ts";

const router = Router();

// Public
router.post("/register", userController.registerUser);

// Authenticated
router.get("/:id", authenticate, userController.getUserById);
router.put(
  "/:id",
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  userController.updateUser
);
router.delete(
  "/:id",
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  userController.deleteUser
);
router.put(
  "/:id/change-password",
  authenticate,
  userController.changePassword
);

export default router;
