import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

// Convert plain password into a secure hash
export const hashPassword = async (password) => {
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  return hashedPassword;
};

// Compare password with stored hash
export const comparePassword = async (password, hashedPassword) => {
  const isMatch = await bcrypt.compare(password, hashedPassword);

  return isMatch;
};