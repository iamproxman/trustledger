import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 160, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    members: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }],
      validate: [(v) => v.length >= 2, "A group needs at least 2 members"],
      required: true,
    },
  },
  { timestamps: true }
);

groupSchema.index({ members: 1, updatedAt: -1 });

export const Group = mongoose.model("Group", groupSchema);
