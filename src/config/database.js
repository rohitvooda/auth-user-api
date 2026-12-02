
import "dotenv/config";

import { PrismaClient } from "../../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";

// Create PostgreSQL adapter
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

// Create Prisma Client
const prisma = new PrismaClient({
  adapter,
});

// Connect to PostgreSQL
export const connectDB = async () => {
  try {
    await prisma.$connect();

    console.log("PostgreSQL connected successfully");
  } catch (error) {
    console.error("Database connection failed:", error.message);

    process.exit(1);
  }
};

export default prisma;
