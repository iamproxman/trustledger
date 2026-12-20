import { loadEnv } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { closeAllClients } from "./utils/realtime.js";

async function start() {
  const config = loadEnv();
  await connectDB(config.mongoUri);
  console.log("[DB] Connected to MongoDB");

  const app = createApp(config);
  const server = app.listen(config.port, () => {
    console.log(`[API] TrustLedger listening on http://localhost:${config.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`[SYS] ${signal} received, closing gracefully...`);
    // Close SSE keep-alive streams immediately so server.close() doesn't hang during restarts.
    closeAllClients();
    server.closeAllConnections?.();
    const force = setTimeout(() => process.exit(0), 2000);
    force.unref();
    server.close(async () => {
      clearTimeout(force);
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((err) => {
  console.error("[FATAL]", err.message);
  process.exit(1);
});
