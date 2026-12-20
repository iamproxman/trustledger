import test from "node:test";
import assert from "node:assert/strict";
import { decryptNote, encryptNote } from "../src/utils/crypto.js";
import {
  computeCleanStreak,
  computeReliabilityScore,
  getCycleKey,
  simplifyDebts,
} from "../src/utils/ledger.js";

const KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("AES-256-GCM encrypts and decrypts private notes with random IVs", () => {
  const ct1 = encryptNote("Dinner at Malhar", KEY);
  const ct2 = encryptNote("Dinner at Malhar", KEY);
  assert.notEqual(ct1, ct2);
  assert.equal(decryptNote(ct1, KEY), "Dinner at Malhar");
  assert.equal(decryptNote(ct2, KEY), "Dinner at Malhar");
  assert.equal(decryptNote("bad:payload", KEY), "[Encrypted note unreadable]");
});

test("simplifyDebts reduces circular debts to minimum transfers", () => {
  const transfers = simplifyDebts([
    { from: "A", to: "B", amountPaise: 50000 },
    { from: "B", to: "C", amountPaise: 50000 },
    { from: "C", to: "A", amountPaise: 30000 },
  ]);
  assert.equal(transfers.length, 1);
  assert.deepEqual(transfers[0], { from: "A", to: "C", amountPaise: 20000 });
});

test("computeReliabilityScore ignores unconfirmed pending spam", () => {
  const entries = [
    { debtor: "U1", creditor: "U2", createdBy: "U2", status: "PENDING", amountPaise: 10000 },
    { debtor: "U1", creditor: "U2", createdBy: "U2", status: "PENDING", amountPaise: 10000 },
  ];
  const result = computeReliabilityScore(entries, "U1");
  assert.equal(result.score, 80); // Baseline untouched by unconfirmed spam
  assert.equal(result.responseRate, 0);
});

test("computeReliabilityScore rewards on-time settlement and penalizes overdue confirmed debt", () => {
  const pastDue = new Date("2025-01-01T00:00:00Z");
  const now = new Date("2025-02-01T00:00:00Z");
  const entries = [
    {
      debtor: "U1",
      creditor: "U2",
      createdBy: "U2",
      status: "SETTLED",
      dueDate: new Date("2025-01-10T00:00:00Z"),
      settledAt: new Date("2025-01-05T00:00:00Z"),
    },
    {
      debtor: "U1",
      creditor: "U2",
      createdBy: "U2",
      status: "CONFIRMED",
      dueDate: pastDue,
    },
  ];
  const result = computeReliabilityScore(entries, "U1", now);
  assert.equal(result.score, 72); // 80 + 4 (on-time) - 12 (overdue)
  assert.equal(result.settledOnTime, 1);
  assert.equal(result.overdueConfirmed, 1);
});

test("getCycleKey respects custom cycle day boundary", () => {
  assert.equal(getCycleKey("2026-03-04T00:00:00Z", 5), "2026-02");
  assert.equal(getCycleKey("2026-03-05T00:00:00Z", 5), "2026-03");
});

test("computeCleanStreak unlocks rewards only for clean settled months", () => {
  const entries = [
    { debtor: "U1", status: "SETTLED", cycleKey: "2026-03" },
    { debtor: "U1", status: "SETTLED", cycleKey: "2026-02" },
    { debtor: "U1", status: "SETTLED", cycleKey: "2026-01" },
  ];
  const res = computeCleanStreak(entries, "U1");
  assert.equal(res.streak, 3);
  assert.equal(res.rewards[0].unlocked, true);
  assert.equal(res.rewards[1].unlocked, true);
  assert.equal(res.rewards[2].unlocked, false);
});
