import { createHash, randomBytes } from "node:crypto";
import prisma from "../config/database.js";
import { comparePassword, hashPassword } from "../utils/password.js";
import { sendAccountEmail } from "../utils/mail.js";
import { revokeAllSessions } from "../utils/jwt.js";
import { ApiError } from "../utils/api-error.js";

const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
};
const tokenHash = (token) => createHash("sha256").update(token).digest("hex");
const tokenUrl = (path, token) => `${(process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "")}/${path}?token=${encodeURIComponent(token)}`;

const issueOneTimeToken = async ({ userId, type, path, subject }) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await prisma.$transaction([
    prisma.oneTimeToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.oneTimeToken.create({
      data: { userId, type, tokenHash: tokenHash(token), expiresAt },
    }),
  ]);
  try {
    await sendAccountEmail({
      to: (await prisma.user.findUnique({ where: { id: userId }, select: { email: true } })).email,
      subject,
      text: `Use this link within one hour: ${tokenUrl(path, token)}\nIf you did not request this, you can ignore this email.`,
    });
  } catch (error) {
    console.error("Account email delivery failed", error.message);
  }
};

export const findUserByEmail = (email) => prisma.user.findUnique({ where: { email } });

export const createUser = ({ name, email, passwordHash }) =>
  prisma.user.create({ data: { name, email, passwordHash }, select: publicUserFields });

export const findPublicUserById = (id) =>
  prisma.user.findUnique({ where: { id }, select: publicUserFields });

export const registerUserService = async ({ name, email, password }) => {
  const passwordHash = await hashPassword(password);
  const user = await createUser({ name, email, passwordHash });
  await issueOneTimeToken({
    userId: user.id,
    type: "EMAIL_VERIFICATION",
    path: "verify-email",
    subject: "Verify your email address",
  });
  return user;
};

export const loginUserService = async ({ email, password }) => {
  const user = await findUserByEmail(email);
  if (!user || !(await comparePassword(password, user.passwordHash)) || !user.emailVerifiedAt) return null;
  const { passwordHash, ...publicUser } = user;
  return publicUser;
};

export const verifyEmailService = async (token) => {
  const now = new Date();
  const record = await prisma.oneTimeToken.findUnique({ where: { tokenHash: tokenHash(token) } });
  if (!record || record.type !== "EMAIL_VERIFICATION" || record.usedAt || record.expiresAt <= now) {
    throw new ApiError(400, "Verification link is invalid or expired");
  }
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.oneTimeToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new ApiError(400, "Verification link is invalid or expired");
    await tx.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: now },
    });
  });
  return findPublicUserById(record.userId);
};

export const resendVerificationService = async (email) => {
  const user = await findUserByEmail(email);
  if (user && !user.emailVerifiedAt) {
    await issueOneTimeToken({
      userId: user.id,
      type: "EMAIL_VERIFICATION",
      path: "verify-email",
      subject: "Verify your email address",
    });
  }
};

export const requestPasswordResetService = async (email) => {
  const user = await findUserByEmail(email);
  if (user) {
    await issueOneTimeToken({
      userId: user.id,
      type: "PASSWORD_RESET",
      path: "reset-password",
      subject: "Reset your password",
    });
  }
};

export const resetPasswordService = async ({ token, password }) => {
  const now = new Date();
  const record = await prisma.oneTimeToken.findUnique({ where: { tokenHash: tokenHash(token) } });
  if (!record || record.type !== "PASSWORD_RESET" || record.usedAt || record.expiresAt <= now) {
    throw new ApiError(400, "Password reset link is invalid or expired");
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.oneTimeToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new ApiError(400, "Password reset link is invalid or expired");
    await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
  });
};

export const sendVerificationAgainService = resendVerificationService;

export const userPublicFields = publicUserFields;
