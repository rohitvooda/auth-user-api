import prisma from "../config/database.js";

export const findUserByEmail = (email) =>
  prisma.user.findUnique({ where: { email } });

export const createUser = ({ name, email, passwordHash }) =>
  prisma.user.create({
    data: { name, email, passwordHash },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });
