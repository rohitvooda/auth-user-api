import express from "express";
import { deleteUserByAdmin, getUserById, listUsers, updateUserByAdmin } from "../controllers/admin.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate, validateParams, validateQuery } from "../middleware/validate.middleware.js";
import { adminListQuerySchema, adminUpdateSchema, userIdParamsSchema } from "../validators/admin.validator.js";

const router = express.Router();
router.use(requireAuth, requireRole("ADMIN"));
router.get("/users", validateQuery(adminListQuerySchema), listUsers);
router.get("/users/:id", validateParams(userIdParamsSchema), getUserById);
router.patch("/users/:id", validateParams(userIdParamsSchema), validate(adminUpdateSchema), updateUserByAdmin);
router.delete("/users/:id", validateParams(userIdParamsSchema), deleteUserByAdmin);

export default router;
