import { Router } from "express";
import { z } from "zod";
import { Group } from "../models/Group.js";
import { Entry } from "../models/Entry.js";
import { Friendship, sortedPair } from "../models/Friendship.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, HttpError } from "../utils/asyncHandler.js";
import { decryptNote, encryptNote } from "../utils/crypto.js";
import { getCycleKey, simplifyDebts } from "../utils/ledger.js";
import { emitToUsers } from "../utils/realtime.js";

const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(160).optional().default(""),
  memberIds: z.array(z.string().min(12)).min(1, "Select at least one friend"),
});

const splitSchema = z.object({
  totalRupees: z.number().finite().min(2, "Minimum ₹2 to split").max(1000000),
  category: z.enum(["Food", "Travel", "Rent", "Cash", "Shopping", "Other"]).optional().default("Other"),
  note: z.string().trim().max(240).optional().default(""),
  // Optional subset of group member IDs to split among individuals instead of everyone.
  memberIds: z.array(z.string().min(12)).optional(),
  includeMe: z.boolean().optional().default(true),
});

export function createGroupsRouter(config) {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const groups = await Group.find({ members: uid })
        .sort({ updatedAt: -1 })
        .populate("members", "name handle email upiId bankName bankLast4 bankIfsc")
        .lean();

      const groupIds = groups.map((g) => g._id);
      const entries = await Entry.find({ groupId: { $in: groupIds } }).lean();

      const payload = groups.map((g) => {
        const gid = String(g._id);
        const gEntries = entries.filter((e) => String(e.groupId) === gid);
        const activeEdges = [];
        let myNetPaise = 0;

        for (const e of gEntries) {
          if (["CONFIRMED", "SETTLE_REQUESTED"].includes(e.status)) {
            activeEdges.push({
              from: String(e.debtor),
              to: String(e.creditor),
              amountPaise: e.amountPaise,
            });
            if (String(e.creditor) === uid) myNetPaise += e.amountPaise;
            if (String(e.debtor) === uid) myNetPaise -= e.amountPaise;
          }
        }

        const userMap = new Map(
          g.members.map((m) => [
            String(m._id),
            { id: String(m._id), name: m.name, handle: m.handle, upiId: m.upiId || "" },
          ])
        );

        return {
          id: gid,
          name: g.name,
          description: g.description,
          members: g.members.map((m) => ({
            id: String(m._id),
            name: m.name,
            handle: m.handle,
            email: m.email,
            upiId: m.upiId || "",
            bankName: m.bankName || "",
            bankLast4: m.bankLast4 || "",
            bankIfsc: m.bankIfsc || "",
          })),
          entryCount: gEntries.length,
          myNetPaise,
          simplifiedTransfers: simplifyDebts(activeEdges).map((t) => ({
            from: userMap.get(t.from) || { id: t.from, name: "Member" },
            to: userMap.get(t.to) || { id: t.to, name: "Member" },
            amountPaise: t.amountPaise,
          })),
        };
      });

      res.json({ groups: payload });
    })
  );

  router.post(
    "/",
    validateBody(createGroupSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const uniqueOthers = [...new Set(req.body.memberIds.filter((id) => id !== uid))];
      if (uniqueOthers.length === 0) throw new HttpError(400, "Add at least one friend to create a group");

      for (const otherId of uniqueOthers) {
        const users = sortedPair(uid, otherId);
        const f = await Friendship.findOne({ "users.0": users[0], "users.1": users[1], status: "ACCEPTED" });
        if (!f) throw new HttpError(403, "All group members must be accepted friends in your circle");
      }

      const group = await Group.create({
        name: req.body.name,
        description: req.body.description,
        createdBy: uid,
        members: [uid, ...uniqueOthers],
      });
      emitToUsers([uid, ...uniqueOthers], "group_update", { groupId: String(group._id) });
      res.status(201).json({ groupId: String(group._id) });
    })
  );

  router.get(
    "/:groupId/entries",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const group = await Group.findById(req.params.groupId).populate("members", "name handle").lean();
      if (!group || !group.members.some((m) => String(m._id) === uid)) {
        throw new HttpError(404, "Group not found");
      }
      const userMap = new Map(group.members.map((m) => [String(m._id), m.name]));
      const entries = await Entry.find({ groupId: group._id }).sort({ createdAt: 1 }).lean();

      res.json({
        entries: entries.map((e) => ({
          id: String(e._id),
          creditor: String(e.creditor),
          creditorName: userMap.get(String(e.creditor)) || "Member",
          debtor: String(e.debtor),
          debtorName: userMap.get(String(e.debtor)) || "Member",
          createdBy: String(e.createdBy),
          settleRequestedBy: e.settleRequestedBy ? String(e.settleRequestedBy) : null,
          amountPaise: e.amountPaise,
          note: decryptNote(e.encryptedNote, config.encryptionKey),
          category: e.category,
          status: e.status,
          cycleKey: e.cycleKey,
          createdAt: e.createdAt,
        })),
      });
    })
  );

  router.post(
    "/:groupId/split",
    validateBody(splitSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const group = await Group.findById(req.params.groupId).lean();
      if (!group || !group.members.some((m) => String(m) === uid)) {
        throw new HttpError(404, "Group not found");
      }
      const groupMemberIds = group.members.map(String);
      const selected = req.body.memberIds?.length
        ? [...new Set(req.body.memberIds.filter((id) => groupMemberIds.includes(id)))]
        : groupMemberIds.filter((id) => id !== uid);

      if (selected.length === 0) {
        throw new HttpError(400, "Select at least one group member to split with");
      }

      const others = selected.filter((id) => id !== uid);
      if (others.length === 0) {
        throw new HttpError(400, "Select at least one other member to split with");
      }

      const divisor = req.body.includeMe ? others.length + 1 : others.length;
      const totalPaise = Math.round(req.body.totalRupees * 100);
      const sharePaise = Math.floor(totalPaise / divisor);
      if (sharePaise < 100) throw new HttpError(400, "Each member's share must be at least ₹1");

      const user = await User.findById(uid).select("cycleDay").lean();
      const cycleKey = getCycleKey(new Date(), user?.cycleDay || 1);
      const encryptedNote = encryptNote(
        req.body.note || `Split in ${group.name}`,
        config.encryptionKey
      );

      const docs = others.map((otherId) => ({
        creditor: uid,
        debtor: otherId,
        createdBy: uid,
        groupId: group._id,
        amountPaise: sharePaise,
        encryptedNote,
        category: req.body.category,
        status: "PENDING",
        cycleKey,
        audit: [{ action: "CREATED", by: uid, at: new Date() }],
      }));

      await Entry.insertMany(docs);
      await Group.updateOne({ _id: group._id }, { $set: { updatedAt: new Date() } });
      emitToUsers(groupMemberIds, "group_update", { groupId: String(group._id) });
      res.status(201).json({ createdCount: docs.length, sharePaise });
    })
  );

  return router;
}
