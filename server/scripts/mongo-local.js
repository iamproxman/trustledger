import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const dataDir = path.join(rootDir, ".mongo-data");
const port = Number(process.env.MONGO_PORT || 27018);

fs.mkdirSync(dataDir, { recursive: true });

// Reuse cached mongodb-memory-server binary so no global install or Atlas URI is needed.
const cacheDir = path.join(os.homedir(), ".cache", "mongodb-binaries");
const cached = fs.existsSync(cacheDir)
  ? fs.readdirSync(cacheDir).find((f) => f.startsWith("mongod-"))
  : null;
const mongodBin = cached ? path.join(cacheDir, cached) : "mongod";

const proc = spawn(
  mongodBin,
  [
    "--dbpath",
    dataDir,
    "--port",
    String(port),
    "--bind_ip",
    "127.0.0.1",
    "--replSet",
    "rs0",
    "--quiet",
  ],
  { stdio: "inherit" }
);

async function initReplicaSet() {
  const uri = `mongodb://127.0.0.1:${port}/admin?directConnection=true`;
  for (let i = 0; i < 30; i += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
      const admin = mongoose.connection.db.admin();
      try {
        await admin.command({ replSetGetStatus: 1 });
      } catch {
        await admin.command({
          replSetInitiate: {
            _id: "rs0",
            members: [{ _id: 0, host: `127.0.0.1:${port}` }],
          },
        });
      }
      await mongoose.disconnect();
      console.log(`[MONGO] Local replica set rs0 ready at mongodb://127.0.0.1:${port}/trustledger?replicaSet=rs0`);
      return;
    } catch {
      await mongoose.disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  console.error("[MONGO] Timed out waiting for local mongod to accept connections.");
}

initReplicaSet();

const stop = () => {
  proc.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
proc.on("exit", (code) => process.exit(code ?? 0));
