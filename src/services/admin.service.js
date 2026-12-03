import prisma from "../config/database.js";

const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
};

export const listUsersService = async ({ page, limit, search, role, sort, order }) => {
  const where = {
    ...(role ? { role } : {}),
    ...(search ? {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: publicUserFields,
      orderBy: { [sort]: order },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);
  return { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getUserByIdService = (id) => prisma.user.findUnique({ where: { id }, select: publicUserFields });

export const updateUserByAdminService = (id, data) => prisma.user.update({
  where: { id },
  data,
  select: publicUserFields,
});

export const deleteUserByAdminService = (id) => prisma.user.delete({
  where: { id },
  select: publicUserFields,
});
