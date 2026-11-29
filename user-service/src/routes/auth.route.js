import { Router } from "express";

import {
  registerController,
  selectTenantController,
  refreshTokenController,
  loginController,
  logoutController,
} from "../controllers/auth.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  registerSchema,
  loginSchema,
  selectTenantSchema,
  refreshTokenSchema,
  logoutSchema,
} from "../schema/auth.schema.js";

const router = Router();

router.post("/register", validate(registerSchema), registerController);
router.post("/login", validate(loginSchema), loginController);
router.post(
  "/select-tenant",
  authenticate,
  validate(selectTenantSchema),
  selectTenantController,
);
router.post("/refresh", validate(refreshTokenSchema), refreshTokenController);
router.post("/logout", authenticate, validate(logoutSchema), logoutController);

export default router;
