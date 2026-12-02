import { registerSchema } from "../validators/auth.validator.js";
import { registerUserService } from "../services/auth.service.js";

export const registerUser = async (req, res, next) => {
  try {
    // 1. Validate request data
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    // 2. Register user through service
    const user = await registerUserService(validation.data);

    // 3. Return response
    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: {
        user,
      },
    });
  } catch (error) {
    // Handle duplicate email race condition
    if (error?.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    // Pass unexpected errors to centralized error middleware
    return next(error);
  }
};