import jwt from "jsonwebtoken";
import { HttpError } from "../utils/asyncHandler.js";

export function requireAuth(jwtSecret) {
  return (req, _res, next) => {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      return next(new HttpError(401, "Authentication required"));
    }
    try {
      const payload = jwt.verify(token, jwtSecret);
      req.userId = payload.sub;
      return next();
    } catch {
      return next(new HttpError(401, "Invalid or expired token"));
    }
  };
}
