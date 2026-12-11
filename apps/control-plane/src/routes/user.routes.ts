import { Router } from "express";
import * as userController from "../modules/user/user.controller.ts";
import * as refreshTokenController from "../modules/user/refresh-token.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { authorize } from "../middleware/authorization.ts";
import { ROLES } from "../../../../packages/shared/src/constants/role.ts";
import { authRateLimit } from "../middleware/rateLimmter.ts";

const router = Router();

// Public
router.post("/register", userController.registerUser);
router.post("/login", authRateLimit, userController.loginUser);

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
