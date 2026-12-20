import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User.js";
import { validateBody } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../utils/asyncHandler.js";
import { broadcastAll } from "../utils/realtime.js";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, "Handle must be 3-24 chars: letters, numbers, or underscore"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  cycleDay: z.number().int().min(1).max(28).optional().default(1),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export function createAuthRouter(config) {
  const router = Router();
  const signToken = (userId) =>
    jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: "7d" });

  router.post(
    "/register",
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const { name, email, handle, password, cycleDay } = req.body;
      const existing = await User.findOne({ $or: [{ email: email.toLowerCase() }, { handle }] });
      if (existing) {
        const field = existing.email === email.toLowerCase() ? "email" : "handle";
        throw new HttpError(409, `An account with this ${field} already exists`);
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await User.create({
        name,
        email: email.toLowerCase(),
        handle,
        passwordHash,
        cycleDay,
      });
      res.status(201).json({ token: signToken(user._id), user: user.toPublic() });
    })
  );

  router.post(
    "/login",
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.body;
      const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new HttpError(401, "Invalid email or password");
      }
      res.json({ token: signToken(user._id), user: user.toPublic() });
    })
  );

  router.get(
    "/me",
    requireAuth(config.jwtSecret),
    asyncHandler(async (req, res) => {
      const user = await User.findById(req.userId);
      if (!user) throw new HttpError(404, "User not found");
      res.json({ user: user.toPublic() });
    })
  );

  const profileSchema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    cycleDay: z.number().int().min(1).max(28).optional(),
    upiId: z
      .string()
      .trim()
      .max(80)
      .refine((v) => !v || /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v), "Invalid UPI ID (example: name@okaxis)")
      .optional(),
    bankName: z.string().trim().max(80).optional(),
    bankLast4: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{4}$/.test(v), "Enter last 4 digits only")
      .optional(),
    bankIfsc: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => !v || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Invalid IFSC format")
      .optional(),
  });

  router.patch(
    "/profile",
    requireAuth(config.jwtSecret),
    validateBody(profileSchema),
    asyncHandler(async (req, res) => {
      const user = await User.findByIdAndUpdate(req.userId, { $set: req.body }, { new: true });
      if (!user) throw new HttpError(404, "User not found");
      res.json({ user: user.toPublic() });
    })
  );

  const locationSchema = z.object({
    enabled: z.boolean(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  });

  router.patch(
    "/location",
    requireAuth(config.jwtSecret),
    validateBody(locationSchema),
    asyncHandler(async (req, res) => {
      const update = req.body.enabled && req.body.lat != null && req.body.lng != null
        ? {
            shareLocation: true,
            lastLocation: { lat: req.body.lat, lng: req.body.lng, updatedAt: new Date() },
          }
        : {
            shareLocation: false,
            lastLocation: { lat: null, lng: null, updatedAt: null },
          };
      const user = await User.findByIdAndUpdate(req.userId, { $set: update }, { new: true });
      if (!user) throw new HttpError(404, "User not found");
      broadcastAll("nearby_update", { userId: String(req.userId) });
      res.json({ user: user.toPublic() });
    })
  );

  return router;
}
