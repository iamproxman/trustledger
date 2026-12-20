import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    handle: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9_]{3,24}$/,
    },
    passwordHash: { type: String, required: true, select: false },
    cycleDay: { type: Number, default: 1, min: 1, max: 28 },
    upiId: { type: String, trim: true, maxlength: 80, default: "" },
    bankName: { type: String, trim: true, maxlength: 80, default: "" },
    bankLast4: { type: String, trim: true, maxlength: 4, default: "" },
    bankIfsc: { type: String, trim: true, uppercase: true, maxlength: 11, default: "" },
    // Opt-in approximate location for nearby low-score reminders (cleared when user opts out).
    shareLocation: { type: Boolean, default: false },
    lastLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function () {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    handle: this.handle,
    cycleDay: this.cycleDay,
    upiId: this.upiId || "",
    bankName: this.bankName || "",
    bankLast4: this.bankLast4 || "",
    bankIfsc: this.bankIfsc || "",
    shareLocation: Boolean(this.shareLocation),
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model("User", userSchema);
