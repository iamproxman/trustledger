import mongoose from "mongoose";

const idempotencySchema = new mongoose.Schema({
  key: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  responseStatus: { type: Number, required: true },
  responseBody: { type: mongoose.Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now, expires: 86400 }, // 24h TTL cleanup
});

idempotencySchema.index({ userId: 1, key: 1 }, { unique: true });

export const Idempotency = mongoose.model("Idempotency", idempotencySchema);
