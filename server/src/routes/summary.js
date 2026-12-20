import { Router } from "express";
import { Entry } from "../models/Entry.js";
import { Friendship } from "../models/Friendship.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { computeCleanStreak, computeReliabilityScore, simplifyDebts } from "../utils/ledger.js";

export function createSummaryRouter(config) {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get(
    "/dashboard",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const friendships = await Friendship.find({ users: uid, status: "ACCEPTED" }).lean();
      const circleIds = new Set([uid]);
      for (const f of friendships) {
        for (const u of f.users) circleIds.add(String(u));
      }
      const idList = [...circleIds];

      const [users, entries] = await Promise.all([
        User.find({ _id: { $in: idList } }).select("name handle email").lean(),
        Entry.find({ creditor: { $in: idList }, debtor: { $in: idList } }).lean(),
      ]);

      const userMap = new Map(users.map((u) => [String(u._id), { id: String(u._id), name: u.name, handle: u.handle }]));

      let toReceivePaise = 0;
      let toPayPaise = 0;
      let pendingInbox = 0;
      let disputedCount = 0;
      const activeEdges = [];
      const cycleMap = new Map();

      for (const e of entries) {
        const c = String(e.creditor);
        const d = String(e.debtor);
        const involvesMe = c === uid || d === uid;

        if (["CONFIRMED", "SETTLE_REQUESTED"].includes(e.status)) {
          activeEdges.push({ from: d, to: c, amountPaise: e.amountPaise });
          if (involvesMe) {
            if (c === uid) toReceivePaise += e.amountPaise;
            else toPayPaise += e.amountPaise;
          }
        }

        if (involvesMe) {
          if (e.status === "PENDING" && String(e.createdBy) !== uid) pendingInbox += 1;
          if (e.status === "SETTLE_REQUESTED" && String(e.settleRequestedBy) !== uid) pendingInbox += 1;
          if (e.status === "DISPUTED") disputedCount += 1;

          if (e.status !== "CANCELLED") {
            if (!cycleMap.has(e.cycleKey)) {
              cycleMap.set(e.cycleKey, { cycleKey: e.cycleKey, receivedPaise: 0, paidPaise: 0, settledCount: 0, openCount: 0 });
            }
            const bucket = cycleMap.get(e.cycleKey);
            if (e.status === "SETTLED") bucket.settledCount += 1;
            else if (["CONFIRMED", "SETTLE_REQUESTED"].includes(e.status)) bucket.openCount += 1;
            if (["CONFIRMED", "SETTLE_REQUESTED", "SETTLED"].includes(e.status)) {
              if (c === uid) bucket.receivedPaise += e.amountPaise;
              else bucket.paidPaise += e.amountPaise;
            }
          }
        }
      }

      const simplified = simplifyDebts(activeEdges).map((t) => ({
        from: userMap.get(t.from) || { id: t.from, name: "Member" },
        to: userMap.get(t.to) || { id: t.to, name: "Member" },
        amountPaise: t.amountPaise,
      }));

      const reliability = computeReliabilityScore(entries, uid);
      const rewards = computeCleanStreak(entries, uid);
      const cycles = [...cycleMap.values()].sort((a, b) => b.cycleKey.localeCompare(a.cycleKey));

      res.json({
        kpis: {
          toReceivePaise,
          toPayPaise,
          netPaise: toReceivePaise - toPayPaise,
          pendingInbox,
          disputedCount,
          activeEdgeCount: activeEdges.length,
        },
        simplifiedTransfers: simplified,
        reliability,
        rewards,
        cycles,
      });
    })
  );

  return router;
}
