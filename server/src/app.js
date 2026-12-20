import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { createAuthRouter } from "./routes/auth.js";
import { createFriendsRouter } from "./routes/friends.js";
import { createEntriesRouter } from "./routes/entries.js";
import { createGroupsRouter } from "./routes/groups.js";
import { createMessagesRouter } from "./routes/messages.js";
import { createSummaryRouter } from "./routes/summary.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { addClient } from "./utils/realtime.js";

export function createApp(config) {
  const app = express();
  app.disable("x-powered-by");

  app.use(helmet());
  app.use(
    cors({
      origin: config.clientOrigin === "*" ? true : config.clientOrigin.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "64kb" }));

  const isTest = config.nodeEnv === "test";
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 1000 : 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many auth attempts. Please wait a bit." },
  });
  const writeLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: isTest ? 1000 : 45,
    skip: (req) => req.method === "GET" || req.method === "HEAD",
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Rate limit hit. Slow down to keep the ledger clean." },
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "trustledger-api", timestamp: new Date().toISOString() });
  });

  app.get("/api/events", (req, res) => {
    const token = String(req.query.token || "");
    if (!token) return res.status(401).json({ error: "Token required" });
    let userId;
    try {
      userId = jwt.verify(token, config.jwtSecret).sub;
    } catch {
      return res.status(401).json({ error: "Invalid token" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

    const remove = addClient(userId, res);
    const keepAlive = setInterval(() => res.write(": ping\n\n"), 25000);
    req.on("close", () => {
      clearInterval(keepAlive);
      remove();
    });
  });

  app.use("/api/auth", authLimiter, createAuthRouter(config));
  app.use("/api/friends", writeLimiter, createFriendsRouter(config));
  app.use("/api/entries", writeLimiter, createEntriesRouter(config));
  app.use("/api/groups", writeLimiter, createGroupsRouter(config));
  app.use("/api/messages", writeLimiter, createMessagesRouter(config));
  app.use("/api/summary", createSummaryRouter(config));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
