import { loadEnv } from "../src/config/env.js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import prisma from "../src/config/database.js";

loadEnv();

const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error("Usage: npm run admin:promote -- user@example.com");

try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, role: true, emailVerifiedAt: true } });
  if (!user) throw new Error("No account exists for that email address");
  if (!user.emailVerifiedAt) throw new Error("Verify this email address before granting administrator access");
  if (user.role === "ADMIN") {
    console.log("This account is already an administrator.");
  } else {
    const prompt = createInterface({ input: stdin, output: stdout });
    const confirmation = await prompt.question(`Type PROMOTE ${email} to grant administrator access: `);
    prompt.close();
    if (confirmation !== `PROMOTE ${email}`) throw new Error("Administrator promotion cancelled");
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    console.log(`Administrator role granted to ${email}.`);
  }
} finally {
  await prisma.$disconnect();
}
