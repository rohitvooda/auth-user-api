import {
  hashPassword,
  comparePassword,
} from "../src/utils/password.js";

const testPassword = async () => {
  const password = "StrongPass123";

  // Step 1: Hash password
  const hashedPassword = await hashPassword(password);

  console.log("Original Password:", password);
  console.log("Hashed Password:", hashedPassword);

  // Step 2: Check correct password
  const correctPassword = await comparePassword(
    password,
    hashedPassword
  );

  console.log("Correct password:", correctPassword);

  // Step 3: Check incorrect password
  const wrongPassword = await comparePassword(
    "WrongPassword123",
    hashedPassword
  );

  console.log("Wrong password:", wrongPassword);
};

testPassword();