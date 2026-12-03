import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { readFileSync } from "node:fs";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import prisma from "./config/database.js";
import { ApiError } from "./utils/api-error.js";
import { notFound, errorHandler } from "./middleware/error.middleware.js";

const app = express();
const openApiDocument = readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8");

app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use(helmet({ hsts: process.env.NODE_ENV === "production" ? undefined : false }));
app.use(cors({
  origin(origin, callback) {
    const origins = (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map((item) => item.trim());
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
}));
app.use(express.json({ limit: "10kb" }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  handler: (req, res) => res.status(429).json({ success: false, message: "Too many requests; try again later" }),
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  handler: (req, res) => res.status(429).json({ success: false, message: "Too many authentication attempts; try again later" }),
});

app.get("/", (req, res) => res.status(200).json({ success: true, message: "Authentication API is running" }));
app.get("/api/health", (req, res) => res.status(200).json({ success: true, message: "Server is healthy" }));
app.get("/api/ready", async (req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({ success: true, message: "Dependencies are ready" });
  } catch { return next(new ApiError(503, "Database is unavailable")); }
});
app.get("/api/openapi.yaml", (req, res) => res.type("text/yaml").send(openApiDocument));

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/chat", chatRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
