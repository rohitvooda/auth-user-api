import { registerSchema } from "../src/validators/auth.validator.js";

const userData = {
  name: "Rohit",
  email: "ROHIT@EXAMPLE.COM",
  password: "StrongPass123",
};

const result = registerSchema.safeParse(userData);

if (result.success) {
  console.log("Validation successful!");
  console.log(result.data);
} else {
  console.log("Validation failed!");
  console.log(result.error.issues);
}