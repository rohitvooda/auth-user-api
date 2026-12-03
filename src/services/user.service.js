import prisma from "../config/database.js";
import { comparePassword, hashPassword } from "../utils/password.js";

const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
};

export const updateProfileService = (userId, data) =>
  prisma.user.update({
    where: { id: userId },
    data: { name: data.name },
    select: publicUserFields,
  });

export const changePasswordService = async (
  userId,
  { currentPassword, newPassword },
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user || !(await comparePassword(currentPassword, user.passwordHash))) {
    return null;
  }

  const passwordHash = await hashPassword(newPassword);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
      select: publicUserFields,
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return updated;
  });
};

export const deleteOwnAccountService = async (userId, password) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user || !(await comparePassword(password, user.passwordHash))) {
    return null;
  }

  return prisma.user.delete({
    where: { id: userId },
    select: publicUserFields,
  });
};
