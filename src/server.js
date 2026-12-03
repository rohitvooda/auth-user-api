import "dotenv/config";
import { createServer } from "node:http";

import app from "./app.js";
import prisma, { connectDB } from "./config/database.js";
import { loadEnv } from "./config/env.js";
import { initializeRealtime } from "./realtime/socket.js";

const httpServer = createServer(app);
let realtimeServer;
let shuttingDown = false;
let authRecordCleanupTimer;

const cleanupExpiredAuthRecords = async () => {
  const now = new Date();
  const [sessions, tokens] = await prisma.$transaction([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.oneTimeToken.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  console.info("Expired authentication records cleaned", { sessions: sessions.count, tokens: tokens.count });
};

export const startServer = async () => {
  const env = loadEnv();
  await connectDB();
  await cleanupExpiredAuthRecords();
  authRecordCleanupTimer = setInterval(() => {
    cleanupExpiredAuthRecords().catch((error) => {
      console.error("Expired authentication record cleanup failed", { code: error.code });
    });
  }, 24 * 60 * 60 * 1000);
  authRecordCleanupTimer.unref();

  const allowedOrigins = env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim());
  realtimeServer = initializeRealtime(httpServer, { allowedOrigins });
  await new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(env.PORT, () => {
      httpServer.off("error", reject);
      resolve();
    });
  });
  console.log(`Server running on port ${env.PORT}`);
  console.log("Socket.IO is ready for authenticated connections");
  return httpServer;
};

export const shutdownServer = async (signal = "shutdown") => {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(authRecordCleanupTimer);
  console.info(`Received ${signal}; shutting down gracefully`);
  await new Promise((resolve) => {
    if (realtimeServer) return realtimeServer.close(resolve);
    if (!httpServer.listening) return resolve();
    httpServer.close(resolve);
  });
  await prisma.$disconnect();
};

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    shutdownServer(signal).catch(() => { process.exitCode = 1; });
  });
}

if (process.env.NODE_ENV !== "test") {
  startServer().catch(async (error) => {
    console.error("Server startup failed", { name: error.name, code: error.code });
    await shutdownServer("startup failure").catch(() => {});
    process.exitCode = 1;
  });
}

export { app };
export default httpServer;
