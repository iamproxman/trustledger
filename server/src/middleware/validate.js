import { HttpError } from "../utils/asyncHandler.js";

export const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return next(
      new HttpError(
        400,
        "Validation failed",
        result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
      )
    );
  }
  req.body = result.data;
  return next();
};
