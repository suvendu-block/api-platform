import { Router } from "express";
import * as userController from "../module/user/user.controller.js";
import * as refreshTokenController from "../module/user/refresh-token.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { ROLES } from "../../packages/shared/constants/role.js";
import { authLimiter } from "../middleware/rateLimmter.js";

const router = Router();

// Public
router.post("/register", userController.registerUser);
router.post("/login", authLimiter, userController.loginUser);

// Refresh token rotation
router.post(
  "/refresh",
  refreshTokenController.rotateToken
);

// Logout
router.post(
  "/logout",
  refreshTokenController.logout
);

// Logout all sessions
router.post(
  "/logout-all",
  authenticate,
  refreshTokenController.logoutAll
);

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
