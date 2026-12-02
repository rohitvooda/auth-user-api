import express from "express";

import { registerUser } from "../controllers/auth.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { registerSchema } from "../validators/auth.validator.js";

const router = express.Router();

// POST /api/auth/register
router.post(
  "/register",
  validate(registerSchema),
  registerUser
);

export default router;