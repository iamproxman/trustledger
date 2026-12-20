import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();

const required = ["MONGODB_URI", "JWT_SECRET", "ENCRYPTION_KEY"];

export function loadEnv(overrides = {}) {
  const source = { ...process.env, ...overrides };
  const missing = required.filter((k) => !source[k] || !String(source[k]).trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
  }
  if (!/^[0-9a-fA-F]{64}$/.test(source.ENCRYPTION_KEY)) {
    throw new Error("ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes for AES-256-GCM)");
  }
  if (source.JWT_SECRET.length < 16) {
    throw new Error("JWT_SECRET must be at least 16 characters long");
  }
  return {
    port: Number(source.PORT || 5000),
    nodeEnv: source.NODE_ENV || "development",
    mongoUri: source.MONGODB_URI,
    jwtSecret: source.JWT_SECRET,
    encryptionKey: source.ENCRYPTION_KEY,
    clientOrigin: source.CLIENT_ORIGIN || "http://localhost:5173",
    maxPendingPerPair: Number(source.MAX_PENDING_PER_PAIR || 5),
  };
}
