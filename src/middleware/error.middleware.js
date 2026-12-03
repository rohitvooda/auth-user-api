export const notFound = (req, res) =>
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`,
  });

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Request body contains invalid JSON",
    });
  }

  if (error?.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request body is too large" });
  }

  if (error?.message === "Origin is not allowed by CORS") {
    return res.status(403).json({ success: false, message: "Origin is not allowed" });
  }

  if (error?.name === "ApiError" && Number.isInteger(error.statusCode)) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error?.code === "P2025") {
    return res.status(404).json({
      success: false,
      message: "The requested user was not found",
    });
  }

  console.error("Unhandled request error", {
    name: error?.name || "Error",
    code: error?.code,
    method: req.method,
    path: req.path,
  });

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
