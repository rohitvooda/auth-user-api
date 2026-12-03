import express from "express";

import {
  getCurrentUser,
  forgotPassword,
  loginUser,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  resendVerification,
  registerUser,
  resetPassword,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  emailOnlySchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
} from "../validators/auth.validator.js";

const router = express.Router();

// POST /api/auth/register
router.post("/register", validate(registerSchema), registerUser);
router.post("/login", validate(loginSchema), loginUser);
router.post("/refresh", validate(refreshSchema), refreshSession);
router.post("/verify-email", validate(tokenSchema), verifyEmail);
router.post("/resend-verification", validate(emailOnlySchema), resendVerification);
router.post("/forgot-password", validate(emailOnlySchema), forgotPassword);
router.post("/reset-password", validate(resetPasswordSchema), resetPassword);
router.get("/me", requireAuth, getCurrentUser);
router.post("/logout", requireAuth, validate(refreshSchema), logoutSession);
router.post("/logout-all", requireAuth, logoutAllSessions);

export default router;
