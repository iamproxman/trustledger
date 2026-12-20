export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    return res.status(409).json({ error: `Duplicate value for ${field}` });
  }
  if (err?.name === "CastError") {
    return res.status(400).json({ error: "Invalid identifier format" });
  }
  const status = err?.status || 500;
  const payload = {
    error: status >= 500 ? "Internal server error" : err.message,
  };
  if (err?.details) payload.details = err.details;
  if (status >= 500 && process.env.NODE_ENV !== "test") {
    console.error("[ERROR]", err);
  }
  return res.status(status).json(payload);
}
