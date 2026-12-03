import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters")
    .max(100, "Name cannot exceed 100 characters"),

  email: z
    .string()
    .trim()
    .email("Please provide a valid email address")
    .max(255, "Email cannot exceed 255 characters")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password cannot exceed 72 UTF-8 bytes",
    ),
}).strict();

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please provide a valid email address")
    .max(255, "Email cannot exceed 255 characters")
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(1, "Password is required")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password cannot exceed 72 UTF-8 bytes",
    ),
}).strict();

const emailSchema = z.string().trim().email("Please provide a valid email address").max(255)
  .transform((value) => value.toLowerCase());
const oneTimeTokenSchema = z.string().min(32).max(512);

export const emailOnlySchema = z.object({ email: emailSchema }).strict();
export const tokenSchema = z.object({ token: oneTimeTokenSchema }).strict();
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(4096).optional() }).strict().default({});
export const resetPasswordSchema = z.object({ token: oneTimeTokenSchema, password: z.string()
  .min(8, "Password must contain at least 8 characters")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password cannot exceed 72 UTF-8 bytes") }).strict();
