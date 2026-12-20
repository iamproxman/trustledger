import mongoose from "mongoose";

const friendshipSchema = new mongoose.Schema(
  {
    // Stored sorted ascending so (A, B) and (B, A) map to the exact same unique document.
    users: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }],
      validate: [(v) => v.length === 2 && String(v[0]) !== String(v[1]), "Friendship requires two distinct users"],
      required: true,
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "BLOCKED"],
      default: "PENDING",
      required: true,
    },
  },
  { timestamps: true }
);

friendshipSchema.index({ "users.0": 1, "users.1": 1 }, { unique: true });
friendshipSchema.index({ users: 1, status: 1 });

export function sortedPair(idA, idB) {
  const a = String(idA);
  const b = String(idB);
  return a < b ? [a, b] : [b, a];
}

export const Friendship = mongoose.model("Friendship", friendshipSchema);
