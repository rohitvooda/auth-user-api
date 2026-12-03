import { verifyAccessToken } from "../utils/jwt.js";
import { findPublicUserById } from "../services/auth.service.js";

export const requireAuth = async (req, res, next) => {
  const authorization = req.get("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }

  if (typeof payload !== "object" || typeof payload.sub !== "string" || payload.typ !== "access") {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }

  const user = await findPublicUserById(payload.sub);
  if (!user) {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }

  req.auth = { userId: user.id, user };
  return next();
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.auth || !roles.includes(req.auth.user.role)) {
    return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
  }
  return next();
};
