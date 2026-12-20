import mongoose from "mongoose";

const auditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["CREATED", "EDITED", "CONFIRMED", "DISPUTED", "SETTLE_REQUESTED", "SETTLED", "CANCELLED"],
      required: true,
    },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    at: { type: Date, default: Date.now },
    noteEncrypted: { type: String, default: null },
  },
  { _id: false }
);

const entrySchema = new mongoose.Schema(
  {
    // `debtor` owes `creditor` `amountPaise` (integer paise prevents float drift).
    creditor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    debtor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null, index: true },
    amountPaise: { type: Number, required: true, min: 100, max: 100_000_000 }, // ₹1 to ₹10,00,000
    encryptedNote: { type: String, default: null },
    category: {
      type: String,
      enum: ["Food", "Travel", "Rent", "Cash", "Shopping", "Other"],
      default: "Other",
    },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "DISPUTED", "SETTLE_REQUESTED", "SETTLED", "CANCELLED"],
      default: "PENDING",
      index: true,
    },
    settleRequestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    dueDate: { type: Date, default: null },
    settledAt: { type: Date, default: null },
    cycleKey: { type: String, required: true, index: true }, // YYYY-MM
    editedAt: { type: Date, default: null },
    editCount: { type: Number, default: 0 },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    audit: { type: [auditSchema], default: [] },
  },
  { timestamps: true }
);

entrySchema.index({ creditor: 1, debtor: 1, createdAt: -1 });
entrySchema.index({ debtor: 1, creditor: 1, status: 1 });

export const Entry = mongoose.model("Entry", entrySchema);
