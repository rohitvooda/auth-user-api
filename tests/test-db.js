
import prisma from "../src/config/database.js";

const testDatabase = async () => {
  try {
    const users = await prisma.user.findMany();

    console.log("Database query successful!");
    console.log("Users:", users);
  } catch (error) {
    console.error("Database query failed:", error);
  } finally {
    await prisma.$disconnect();
  }
};

testDatabase();
