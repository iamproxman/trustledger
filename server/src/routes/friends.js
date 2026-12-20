import { Router } from "express";
import { z } from "zod";
import { User } from "../models/User.js";
import { Friendship, sortedPair } from "../models/Friendship.js";
import { Entry } from "../models/Entry.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, HttpError } from "../utils/asyncHandler.js";
import { computeReliabilityScore } from "../utils/ledger.js";

const requestSchema = z.object({
  identifier: z.string().trim().min(2).max(120), // email or @handle
});

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const respondSchema = z.object({
  action: z.enum(["accept", "reject", "block"]),
});

export function createFriendsRouter(config) {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const friendships = await Friendship.find({ users: uid }).populate(
        "users",
        "name email handle cycleDay upiId bankName bankLast4 bankIfsc"
      );
      const acceptedIds = friendships
        .filter((f) => f.status === "ACCEPTED")
        .map((f) => f.users.find((u) => String(u._id) !== uid))
        .filter(Boolean)
        .map((u) => u._id);

      const entries = await Entry.find({
        $or: [{ creditor: uid }, { debtor: uid }, { creditor: { $in: acceptedIds } }, { debtor: { $in: acceptedIds } }],
      }).lean();

      const accepted = [];
      const incoming = [];
      const outgoing = [];

      for (const f of friendships) {
        const other = f.users.find((u) => String(u._id) !== uid);
        if (!other) continue;
        const otherId = String(other._id);

        if (f.status === "ACCEPTED") {
          let netPaise = 0; // positive = they owe me, negative = I owe them
          let pendingCount = 0;
          let actionRequired = 0;

          for (const e of entries) {
            const pairMatches =
              (String(e.creditor) === uid && String(e.debtor) === otherId) ||
              (String(e.creditor) === otherId && String(e.debtor) === uid);
            if (!pairMatches) continue;

            if (["CONFIRMED", "SETTLE_REQUESTED"].includes(e.status)) {
              netPaise += String(e.creditor) === uid ? e.amountPaise : -e.amountPaise;
            }
            if (e.status === "PENDING") {
              pendingCount += 1;
              if (String(e.createdBy) !== uid) actionRequired += 1;
            }
            if (e.status === "SETTLE_REQUESTED" && String(e.settleRequestedBy) !== uid) {
              actionRequired += 1;
            }
          }

          const score = computeReliabilityScore(entries, otherId);
          accepted.push({
            friendshipId: String(f._id),
            user: other.toPublic(),
            netPaise,
            pendingCount,
            actionRequired,
            reliability: score,
          });
        } else if (f.status === "PENDING") {
          const item = {
            friendshipId: String(f._id),
            user: other.toPublic(),
            createdAt: f.createdAt,
          };
          if (String(f.requestedBy) === uid) outgoing.push(item);
          else incoming.push(item);
        }
      }

      accepted.sort((a, b) => Math.abs(b.netPaise) - Math.abs(a.netPaise) || a.user.name.localeCompare(b.user.name));
      res.json({ accepted, incoming, outgoing });
    })
  );

  router.post(
    "/request",
    validateBody(requestSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const raw = req.body.identifier.replace(/^@/, "").toLowerCase();
      const target = await User.findOne({ $or: [{ email: raw }, { handle: raw }] });
      if (!target) throw new HttpError(404, "No user found with that email or handle");
      if (String(target._id) === uid) throw new HttpError(400, "You cannot add yourself as a friend");

      const users = sortedPair(uid, target._id);
      const existing = await Friendship.findOne({ "users.0": users[0], "users.1": users[1] });
      if (existing) {
        if (existing.status === "ACCEPTED") throw new HttpError(409, "You are already connected");
        if (existing.status === "PENDING") throw new HttpError(409, "Friend request already pending");
        throw new HttpError(403, "Cannot send request to this user");
      }

      const friendship = await Friendship.create({ users, requestedBy: uid, status: "PENDING" });
      res.status(201).json({ friendshipId: String(friendship._id), user: target.toPublic() });
    })
  );

  router.patch(
    "/:id/respond",
    validateBody(respondSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const friendship = await Friendship.findById(req.params.id);
      if (!friendship || !friendship.users.some((u) => String(u) === uid)) {
        throw new HttpError(404, "Friend request not found");
      }
      if (friendship.status !== "PENDING") {
        throw new HttpError(409, "This request has already been handled");
      }

      if (req.body.action === "accept") {
        if (String(friendship.requestedBy) === uid) {
          throw new HttpError(403, "Only the recipient can accept a friend request");
        }
        friendship.status = "ACCEPTED";
        await friendship.save();
        return res.json({ status: friendship.status });
      }
      if (req.body.action === "reject") {
        await friendship.deleteOne();
        return res.json({ status: "REJECTED" });
      }
      friendship.status = "BLOCKED";
      await friendship.save();
      return res.json({ status: friendship.status });
    })
  );

  router.get(
    "/nearby",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const radiusMeters = Math.min(Number(req.query.radius || 500), 5000);
      const me = await User.findById(uid).select("shareLocation lastLocation").lean();
      if (!me?.shareLocation || me.lastLocation?.lat == null || me.lastLocation?.lng == null) {
        return res.json({ alerts: [], optedIn: false });
      }

      const friendships = await Friendship.find({ users: uid, status: "ACCEPTED" })
        .populate("users", "name handle shareLocation lastLocation")
        .lean();

      const accepted = friendships
        .map((f) => f.users.find((u) => String(u._id) !== uid))
        .filter(Boolean);
      const ids = accepted.map((u) => u._id);
      const entries = await Entry.find({
        $or: [{ creditor: uid }, { debtor: uid }, { creditor: { $in: ids } }, { debtor: { $in: ids } }],
      }).lean();

      const alerts = [];
      for (const other of accepted) {
        if (!other.shareLocation || other.lastLocation?.lat == null || other.lastLocation?.lng == null) {
          continue;
        }
        const distanceMeters = haversineMeters(
          me.lastLocation.lat,
          me.lastLocation.lng,
          other.lastLocation.lat,
          other.lastLocation.lng
        );
        if (distanceMeters > radiusMeters) continue;

        const score = computeReliabilityScore(entries, other._id);
        let pendingOwedToMePaise = 0;
        for (const e of entries) {
          if (
            String(e.creditor) === uid &&
            String(e.debtor) === String(other._id) &&
            ["CONFIRMED", "SETTLE_REQUESTED", "PENDING"].includes(e.status)
          ) {
            pendingOwedToMePaise += e.amountPaise;
          }
        }
        if (pendingOwedToMePaise > 0) {
          alerts.push({
            userId: String(other._id),
            name: other.name,
            handle: other.handle,
            score: score.score,
            tier: score.tier,
            distanceMeters,
            pendingOwedToMePaise,
          });
        }
      }

      res.json({ alerts, optedIn: true });
    })
  );

  return router;
}
