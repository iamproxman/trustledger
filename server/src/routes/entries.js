import { Router } from "express";
import { z } from "zod";
import { Entry } from "../models/Entry.js";
import { Friendship, sortedPair } from "../models/Friendship.js";
import { Idempotency } from "../models/Idempotency.js";
import { User } from "../models/User.js";
import { runInTransaction } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, HttpError } from "../utils/asyncHandler.js";
import { decryptNote, encryptNote } from "../utils/crypto.js";
import { getCycleKey } from "../utils/ledger.js";
import { emitToUsers } from "../utils/realtime.js";

const createEntrySchema = z.object({
  friendId: z.string().min(12),
  direction: z.enum(["THEY_OWE_ME", "I_OWE_THEM"]),
  amountRupees: z.number().finite().min(1, "Minimum ₹1").max(1000000, "Maximum ₹10,00,000"),
  category: z.enum(["Food", "Travel", "Rent", "Cash", "Shopping", "Other"]).optional().default("Other"),
  note: z.string().trim().max(240).optional().default(""),
  dueDate: z.string().datetime().optional().nullable(),
});

const actionSchema = z.object({
  action: z.enum(["confirm", "dispute", "request_settle", "confirm_settle", "cancel"]),
  reason: z.string().trim().max(240).optional().default(""),
});

function serializeEntry(e, currentUserId, encryptionKey) {
  const uid = String(currentUserId);
  const theyOweMe = String(e.creditor) === uid;
  return {
    id: String(e._id),
    creditor: String(e.creditor),
    debtor: String(e.debtor),
    createdBy: String(e.createdBy),
    settleRequestedBy: e.settleRequestedBy ? String(e.settleRequestedBy) : null,
    theyOweMe,
    isMine: String(e.createdBy) === uid,
    amountPaise: e.amountPaise,
    note: decryptNote(e.encryptedNote, encryptionKey),
    category: e.category,
    status: e.status,
    dueDate: e.dueDate,
    settledAt: e.settledAt,
    cycleKey: e.cycleKey,
    editedAt: e.editedAt || null,
    editCount: e.editCount || 0,
    expiresAt: e.expiresAt,
    createdAt: e.createdAt,
    audit: (e.audit || []).map((a) => ({
      action: a.action,
      by: String(a.by),
      at: a.at,
      note: a.noteEncrypted ? decryptNote(a.noteEncrypted, encryptionKey) : "",
    })),
  };
}

export function createEntriesRouter(config) {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get(
    "/thread/:friendId",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const friendId = String(req.params.friendId);
      const users = sortedPair(uid, friendId);
      const friendship = await Friendship.findOne({ "users.0": users[0], "users.1": users[1], status: "ACCEPTED" });
      if (!friendship) throw new HttpError(403, "You must be accepted friends to view this ledger");

      const entries = await Entry.find({
        $or: [
          { creditor: uid, debtor: friendId },
          { creditor: friendId, debtor: uid },
        ],
      })
        .sort({ createdAt: 1 })
        .lean();

      res.json({ entries: entries.map((e) => serializeEntry(e, uid, config.encryptionKey)) });
    })
  );

  router.post(
    "/",
    validateBody(createEntrySchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const idempotencyKey = req.headers["idempotency-key"]
        ? String(req.headers["idempotency-key"]).trim().slice(0, 128)
        : null;

      if (idempotencyKey) {
        const cached = await Idempotency.findOne({ userId: uid, key: idempotencyKey }).lean();
        if (cached) {
          return res.status(cached.responseStatus).json({ ...cached.responseBody, replayed: true });
        }
      }

      const { friendId, direction, amountRupees, category, note, dueDate } = req.body;
      const users = sortedPair(uid, friendId);
      const friendship = await Friendship.findOne({ "users.0": users[0], "users.1": users[1], status: "ACCEPTED" });
      if (!friendship) throw new HttpError(403, "You can only log expenses with accepted friends");

      const openPending = await Entry.countDocuments({
        createdBy: uid,
        status: "PENDING",
        $or: [
          { creditor: uid, debtor: friendId },
          { creditor: friendId, debtor: uid },
        ],
      });
      if (openPending >= config.maxPendingPerPair) {
        throw new HttpError(
          429,
          `Spam guard: max ${config.maxPendingPerPair} unconfirmed entries allowed with this friend at once. Ask them to confirm or cancel old ones first.`
        );
      }

      const user = await User.findById(uid).select("cycleDay").lean();
      const amountPaise = Math.round(amountRupees * 100);
      const creditor = direction === "THEY_OWE_ME" ? uid : friendId;
      const debtor = direction === "THEY_OWE_ME" ? friendId : uid;
      const encryptedNote = encryptNote(note, config.encryptionKey);
      const cycleKey = getCycleKey(new Date(), user?.cycleDay || 1);

      const responseBody = await runInTransaction(async (session) => {
        const [entry] = await Entry.create(
          [
            {
              creditor,
              debtor,
              createdBy: uid,
              amountPaise,
              encryptedNote,
              category,
              status: "PENDING",
              dueDate: dueDate ? new Date(dueDate) : null,
              cycleKey,
              audit: [{ action: "CREATED", by: uid, at: new Date() }],
            },
          ],
          session ? { session } : undefined
        );
        const body = { entry: serializeEntry(entry, uid, config.encryptionKey) };
        if (idempotencyKey) {
          await Idempotency.create(
            [{ userId: uid, key: idempotencyKey, responseStatus: 201, responseBody: body }],
            session ? { session } : undefined
          );
        }
        return body;
      });

      emitToUsers([uid, friendId], "ledger_update", { friendId });
      res.status(201).json(responseBody);
    })
  );

const editEntrySchema = z.object({
  amountRupees: z.number().finite().min(1, "Minimum ₹1").max(1000000, "Maximum ₹10,00,000"),
  category: z.enum(["Food", "Travel", "Rent", "Cash", "Shopping", "Other"]).optional(),
  note: z.string().trim().max(240).optional(),
});

  router.patch(
    "/:id",
    validateBody(editEntrySchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const entry = await Entry.findById(req.params.id);
      if (!entry) throw new HttpError(404, "Ledger entry not found");
      if (String(entry.createdBy) !== uid) {
        throw new HttpError(403, "Only the person who created this entry can edit it");
      }
      if (entry.status !== "PENDING") {
        throw new HttpError(409, "Only entries waiting for OK can be edited");
      }

      entry.amountPaise = Math.round(req.body.amountRupees * 100);
      if (req.body.category) entry.category = req.body.category;
      if (req.body.note !== undefined) {
        entry.encryptedNote = encryptNote(req.body.note, config.encryptionKey);
      }
      entry.editedAt = new Date();
      entry.editCount = (entry.editCount || 0) + 1;
      entry.audit.push({ action: "EDITED", by: uid, at: entry.editedAt });
      await entry.save();

      emitToUsers([entry.creditor, entry.debtor], "ledger_update", { entryId: String(entry._id) });
      res.json({ entry: serializeEntry(entry, uid, config.encryptionKey) });
    })
  );

  router.patch(
    "/:id/action",
    validateBody(actionSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const { action, reason } = req.body;

      const updated = await runInTransaction(async (session) => {
        const entry = await Entry.findById(req.params.id).session(session || null);
        if (!entry) throw new HttpError(404, "Ledger entry not found");
        const isParticipant = String(entry.creditor) === uid || String(entry.debtor) === uid;
        if (!isParticipant) throw new HttpError(403, "Not authorized to act on this entry");

        const noteEncrypted = reason ? encryptNote(reason, config.encryptionKey) : null;

        if (action === "confirm") {
          if (entry.status !== "PENDING") throw new HttpError(409, "Only pending entries can be confirmed");
          if (String(entry.createdBy) === uid) {
            throw new HttpError(403, "Mutual confirmation required: the other person must confirm");
          }
          entry.status = "CONFIRMED";
          entry.expiresAt = null;
          entry.audit.push({ action: "CONFIRMED", by: uid, at: new Date(), noteEncrypted });
        } else if (action === "cancel") {
          if (entry.status !== "PENDING") throw new HttpError(409, "Only pending entries can be cancelled");
          if (String(entry.createdBy) !== uid) {
            throw new HttpError(403, "Only the creator can cancel a pending entry");
          }
          entry.status = "CANCELLED";
          entry.expiresAt = null;
          entry.audit.push({ action: "CANCELLED", by: uid, at: new Date(), noteEncrypted });
        } else if (action === "dispute") {
          if (!["PENDING", "CONFIRMED", "SETTLE_REQUESTED"].includes(entry.status)) {
            throw new HttpError(409, "Entry cannot be disputed in its current state");
          }
          entry.status = "DISPUTED";
          entry.settleRequestedBy = null;
          entry.audit.push({ action: "DISPUTED", by: uid, at: new Date(), noteEncrypted });
        } else if (action === "request_settle") {
          if (!["CONFIRMED", "DISPUTED"].includes(entry.status)) {
            throw new HttpError(409, "Only confirmed or disputed entries can be marked for settlement");
          }
          entry.status = "SETTLE_REQUESTED";
          entry.settleRequestedBy = uid;
          entry.audit.push({ action: "SETTLE_REQUESTED", by: uid, at: new Date(), noteEncrypted });
        } else if (action === "confirm_settle") {
          if (entry.status !== "SETTLE_REQUESTED") {
            throw new HttpError(409, "No settlement request is pending on this entry");
          }
          if (String(entry.settleRequestedBy) === uid) {
            throw new HttpError(403, "Mutual confirmation required: the other person must confirm settlement");
          }
          entry.status = "SETTLED";
          entry.settledAt = new Date();
          entry.audit.push({ action: "SETTLED", by: uid, at: entry.settledAt, noteEncrypted });
        }

        await entry.save(session ? { session } : undefined);
        return entry;
      });

      emitToUsers([updated.creditor, updated.debtor], "ledger_update", { entryId: String(updated._id) });
      res.json({ entry: serializeEntry(updated, uid, config.encryptionKey) });
    })
  );

  return router;
}
