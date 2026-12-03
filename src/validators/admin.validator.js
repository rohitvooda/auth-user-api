import { z } from "zod";

export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(255).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  sort: z.enum(["createdAt", "name", "email"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
}).strict();

export const adminUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const userIdParamsSchema = z.object({ id: z.uuid() }).strict();
