import {
  loginUserService,
  registerUserService,
  requestPasswordResetService,
  resendVerificationService,
  resetPasswordService,
  verifyEmailService,
} from "../services/auth.service.js";
import {
  createSession,
  revokeAllSessions,
  revokeSession,
  rotateRefreshToken,
} from "../utils/jwt.js";

const refreshLifetime = process.env.JWT_REFRESH_EXPIRES_IN || "7d";
const [, refreshAmount, refreshUnit] = refreshLifetime.match(/^(\d+)([smhd])$/) || [];
const refreshUnitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/auth",
  maxAge: Number(refreshAmount || 7) * (refreshUnitMs[refreshUnit] || refreshUnitMs.d),
};

const requestRefreshToken = (req) => {
  if (req.body?.refreshToken) return req.body.refreshToken;
  const cookie = req.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith("refresh_token="));
  return cookie ? cookie.slice("refresh_token=".length) : null;
};

export const registerUser = async (req, res, next) => {
  try {
    const user = await registerUserService(req.body);

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: {
        user,
        message: "Check your email for a verification link before signing in.",
      },
    });
  } catch (error) {
    // Handle duplicate email race condition
    if (error?.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    // Pass unexpected errors to centralized error middleware
    return next(error);
  }
};

export const loginUser = async (req, res, next) => {
  try {
    const user = await loginUserService(req.body);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const session = await createSession(user.id);
    res.cookie("refresh_token", session.refreshToken, refreshCookieOptions);
    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: { user, token: session.token },
    });
  } catch (error) {
    return next(error);
  }
};

export const refreshSession = async (req, res, next) => {
  try {
    const session = await rotateRefreshToken(requestRefreshToken(req));
    if (!session) return res.status(401).json({ success: false, message: "Refresh token is invalid or expired" });
    res.cookie("refresh_token", session.refreshToken, refreshCookieOptions);
    return res.status(200).json({ success: true, data: { userId: session.userId, token: session.token } });
  } catch (error) { return next(error); }
};

export const logoutSession = async (req, res, next) => {
  try {
    const refreshToken = requestRefreshToken(req);
    if (refreshToken) await revokeSession(req.auth.userId, refreshToken);
    res.clearCookie("refresh_token", refreshCookieOptions);
    return res.status(200).json({ success: true, message: "Session signed out" });
  } catch (error) { return next(error); }
};

export const logoutAllSessions = async (req, res, next) => {
  try {
    await revokeAllSessions(req.auth.userId);
    res.clearCookie("refresh_token", refreshCookieOptions);
    return res.status(200).json({ success: true, message: "All sessions signed out" });
  } catch (error) { return next(error); }
};

export const verifyEmail = async (req, res, next) => {
  try {
    const user = await verifyEmailService(req.body.token);
    return res.status(200).json({ success: true, message: "Email verified", data: { user } });
  } catch (error) { return next(error); }
};

export const resendVerification = async (req, res, next) => {
  try {
    await resendVerificationService(req.body.email);
    return res.status(202).json({ success: true, message: "If the account needs verification, an email has been sent" });
  } catch (error) { return next(error); }
};

export const forgotPassword = async (req, res, next) => {
  try {
    await requestPasswordResetService(req.body.email);
    return res.status(202).json({ success: true, message: "If an account exists for that email, a reset link has been sent" });
  } catch (error) { return next(error); }
};

export const resetPassword = async (req, res, next) => {
  try {
    await resetPasswordService(req.body);
    return res.status(200).json({ success: true, message: "Password reset successfully. Sign in again." });
  } catch (error) { return next(error); }
};

export const getCurrentUser = async (req, res, next) => {
  try {
    return res.status(200).json({ success: true, data: { user: req.auth.user } });
  } catch (error) {
    return next(error);
  }
};
