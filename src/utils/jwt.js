import jwt from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import prisma from "../config/database.js";

const accessSecret = () => process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const refreshSecret = () => process.env.JWT_REFRESH_SECRET;
const jwtContext = { issuer: "auth-user-api", audience: "auth-user-api" };
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export const signAccessToken = (user) => jwt.sign(
  { sub: user.id, typ: "access" },
  accessSecret(),
  { algorithm: "HS256", ...jwtContext, expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || "15m" },
);

const createRefreshToken = (userId, sessionId) => jwt.sign(
  { sub: userId, sid: sessionId, typ: "refresh", jti: randomUUID() },
  refreshSecret(),
  { algorithm: "HS256", ...jwtContext, expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" },
);

export const createSession = async (userId) => {
  const id = randomUUID();
  const refreshToken = createRefreshToken(userId, id);
  const { exp } = jwt.decode(refreshToken);
  await prisma.session.create({
    data: {
      id,
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(exp * 1000),
    },
  });
  return { token: signAccessToken({ id: userId }), refreshToken };
};

export const rotateRefreshToken = async (refreshToken) => {
  let payload;
  try {
    payload = jwt.verify(refreshToken, refreshSecret(), { algorithms: ["HS256"], ...jwtContext });
  } catch {
    return null;
  }
  if (payload.typ !== "refresh" || typeof payload.sub !== "string" || typeof payload.sid !== "string") return null;

  const session = await prisma.session.findUnique({ where: { id: payload.sid } });
  if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) return null;
  if (session.tokenHash !== hashToken(refreshToken)) {
    await prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }

  const nextRefreshToken = createRefreshToken(session.userId, session.id);
  const { exp } = jwt.decode(nextRefreshToken);
  const rotated = await prisma.session.updateMany({
    where: { id: session.id, tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { tokenHash: hashToken(nextRefreshToken), expiresAt: new Date(exp * 1000) },
  });
  if (rotated.count !== 1) return null;
  return {
    userId: session.userId,
    token: signAccessToken({ id: session.userId }),
    refreshToken: nextRefreshToken,
  };
};

export const revokeSession = async (userId, refreshToken) => {
  try {
    const payload = jwt.verify(refreshToken, refreshSecret(), {
      algorithms: ["HS256"],
      ...jwtContext,
      ignoreExpiration: true,
    });
    if (payload.typ !== "refresh" || payload.sub !== userId || typeof payload.sid !== "string") return false;
    const result = await prisma.session.updateMany({
      where: { id: payload.sid, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  } catch {
    return false;
  }
};

export const revokeAllSessions = (userId) => prisma.session.updateMany({
  where: { userId, revokedAt: null },
  data: { revokedAt: new Date() },
});

export const verifyAccessToken = (token) => jwt.verify(token, accessSecret(), { algorithms: ["HS256"], ...jwtContext });
