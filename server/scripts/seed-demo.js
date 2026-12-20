import { loadEnv } from "../src/config/env.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { Friendship, sortedPair } from "../src/models/Friendship.js";
import { Entry } from "../src/models/Entry.js";
import { Group } from "../src/models/Group.js";
import { encryptNote } from "../src/utils/crypto.js";
import { getCycleKey } from "../src/utils/ledger.js";
import bcrypt from "bcryptjs";

const config = loadEnv();
await connectDB(config.mongoUri);

async function upsertUser({ name, email, handle, password, upiId, bankName, bankLast4, bankIfsc }) {
  let u = await User.findOne({ email });
  if (!u) {
    u = await User.create({
      name,
      email,
      handle,
      passwordHash: await bcrypt.hash(password, 10),
      upiId,
      bankName,
      bankLast4,
      bankIfsc,
    });
  } else {
    u.upiId = upiId;
    u.bankName = bankName;
    u.bankLast4 = bankLast4;
    u.bankIfsc = bankIfsc;
    await u.save();
  }
  return u;
}

async function ensureFriends(a, b) {
  const users = sortedPair(a._id, b._id);
  await Friendship.findOneAndUpdate(
    { "users.0": users[0], "users.1": users[1] },
    { $set: { status: "ACCEPTED", requestedBy: a._id, users } },
    { upsert: true }
  );
}

const manas = await upsertUser({
  name: "Manas Shinde",
  email: "demo@trustledger.dev",
  handle: "manas_demo",
  password: "DemoPass123!",
  upiId: "manas.shinde@okaxis",
  bankName: "HDFC Bank",
  bankLast4: "4821",
  bankIfsc: "HDFC0001234",
});
const rohan = await upsertUser({
  name: "Rohan Verma",
  email: "rohan@trustledger.dev",
  handle: "rohan_demo",
  password: "DemoPass123!",
  upiId: "rohan.v@okhdfcbank",
  bankName: "ICICI Bank",
  bankLast4: "9032",
  bankIfsc: "ICIC0000412",
});
const priya = await upsertUser({
  name: "Priya Nair",
  email: "priya@trustledger.dev",
  handle: "priya_demo",
  password: "DemoPass123!",
  upiId: "priya.nair@okicici",
  bankName: "SBI",
  bankLast4: "1120",
  bankIfsc: "SBIN0003102",
});
const vikram = await upsertUser({
  name: "Vikram Rao",
  email: "vikram@trustledger.dev",
  handle: "vikram_demo",
  password: "DemoPass123!",
  upiId: "vikram.rao@ybl",
  bankName: "Axis Bank",
  bankLast4: "7765",
  bankIfsc: "UTIB0000891",
});

await Promise.all([
  ensureFriends(manas, rohan),
  ensureFriends(manas, priya),
  ensureFriends(manas, vikram),
  ensureFriends(rohan, priya),
  ensureFriends(rohan, vikram),
  ensureFriends(priya, vikram),
]);

// Seed Vikram's bad-score entries (overdue + disputed) once
const existingVikram = await Entry.countDocuments({
  $or: [
    { creditor: manas._id, debtor: vikram._id },
    { creditor: vikram._id, debtor: manas._id },
  ],
});

const oldDue = new Date("2026-10-15T00:00:00Z");
const cycle = getCycleKey(new Date(), 1);
const enc = (t) => encryptNote(t, config.encryptionKey);

if (existingVikram === 0) {
  await Entry.insertMany([
    {
      creditor: manas._id,
      debtor: vikram._id,
      createdBy: manas._id,
      amountPaise: 140000,
      encryptedNote: enc("Concert ticket paid in cash"),
      category: "Other",
      status: "CONFIRMED",
      dueDate: oldDue,
      cycleKey: "2026-10",
      audit: [
        { action: "CREATED", by: manas._id },
        { action: "CONFIRMED", by: vikram._id },
      ],
    },
    {
      creditor: rohan._id,
      debtor: vikram._id,
      createdBy: rohan._id,
      amountPaise: 85000,
      encryptedNote: enc("Fuel split — highway trip"),
      category: "Travel",
      status: "CONFIRMED",
      dueDate: oldDue,
      cycleKey: "2026-10",
      audit: [
        { action: "CREATED", by: rohan._id },
        { action: "CONFIRMED", by: vikram._id },
      ],
    },
    {
      creditor: manas._id,
      debtor: vikram._id,
      createdBy: manas._id,
      amountPaise: 45000,
      encryptedNote: enc("Late-night food order"),
      category: "Food",
      status: "DISPUTED",
      cycleKey: cycle,
      audit: [
        { action: "CREATED", by: manas._id },
        { action: "DISPUTED", by: vikram._id, noteEncrypted: enc("Thought share was ₹300, not ₹450") },
      ],
    },
  ]);
}

// Seed extra settled on-time entries for Priya so she is clearly "Trusted"
const priyaSettled = await Entry.countDocuments({ debtor: priya._id, status: "SETTLED" });
if (priyaSettled === 0) {
  await Entry.insertMany([
    {
      creditor: manas._id,
      debtor: priya._id,
      createdBy: manas._id,
      amountPaise: 50000,
      encryptedNote: enc("Movie tickets (settled same day)"),
      category: "Other",
      status: "SETTLED",
      settledAt: new Date("2026-11-12T00:00:00Z"),
      dueDate: new Date("2026-11-20T00:00:00Z"),
      cycleKey: "2026-11",
      audit: [
        { action: "CREATED", by: manas._id },
        { action: "CONFIRMED", by: priya._id },
        { action: "SETTLED", by: manas._id },
      ],
    },
    {
      creditor: rohan._id,
      debtor: priya._id,
      createdBy: rohan._id,
      amountPaise: 32000,
      encryptedNote: enc("Lunch buffet share"),
      category: "Food",
      status: "SETTLED",
      settledAt: new Date("2026-10-08T00:00:00Z"),
      dueDate: new Date("2026-10-15T00:00:00Z"),
      cycleKey: "2026-10",
      audit: [
        { action: "CREATED", by: rohan._id },
        { action: "CONFIRMED", by: priya._id },
        { action: "SETTLED", by: rohan._id },
      ],
    },
  ]);
}

// Seed "Goa Weekend" group once
let group = await Group.findOne({ name: "Goa Weekend" });
if (!group) {
  group = await Group.create({
    name: "Goa Weekend",
    description: "Villa, scooters, and beach dinner splits",
    createdBy: manas._id,
    members: [manas._id, rohan._id, priya._id, vikram._id],
  });
  await Entry.insertMany([
    {
      creditor: manas._id,
      debtor: rohan._id,
      createdBy: manas._id,
      groupId: group._id,
      amountPaise: 120000,
      encryptedNote: enc("Villa deposit split (₹4,800 ÷ 4)"),
      category: "Rent",
      status: "CONFIRMED",
      cycleKey: cycle,
      audit: [
        { action: "CREATED", by: manas._id },
        { action: "CONFIRMED", by: rohan._id },
      ],
    },
    {
      creditor: manas._id,
      debtor: priya._id,
      createdBy: manas._id,
      groupId: group._id,
      amountPaise: 120000,
      encryptedNote: enc("Villa deposit split (₹4,800 ÷ 4)"),
      category: "Rent",
      status: "CONFIRMED",
      cycleKey: cycle,
      audit: [
        { action: "CREATED", by: manas._id },
        { action: "CONFIRMED", by: priya._id },
      ],
    },
    {
      creditor: manas._id,
      debtor: vikram._id,
      createdBy: manas._id,
      groupId: group._id,
      amountPaise: 120000,
      encryptedNote: enc("Villa deposit split (₹4,800 ÷ 4)"),
      category: "Rent",
      status: "PENDING",
      cycleKey: cycle,
      audit: [{ action: "CREATED", by: manas._id }],
    },
  ]);
}

console.log("[SEED] Rich demo data ready (Manas, Rohan, Priya, Vikram + Goa Weekend group).");
await disconnectDB();
