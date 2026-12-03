import express from "express";

import {
  changeMyPassword,
  deleteMyAccount,
  getMyProfile,
  updateMyProfile,
} from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "../validators/user.validator.js";

const router = express.Router();

router.use(requireAuth);
router.get("/me", getMyProfile);
router.patch("/me", validate(updateProfileSchema), updateMyProfile);
router.patch("/me/password", validate(changePasswordSchema), changeMyPassword);
router.delete("/me", validate(deleteAccountSchema), deleteMyAccount);

export default router;
