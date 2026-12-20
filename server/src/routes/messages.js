import { Router } from "express";
import { z } from "zod";
import { Message } from "../models/Message.js";
import { Friendship, sortedPair } from "../models/Friendship.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, HttpError } from "../utils/asyncHandler.js";
import { decryptNote, encryptNote } from "../utils/crypto.js";
import { emitToUsers } from "../utils/realtime.js";

const sendSchema = z.object({
  friendId: z.string().min(12),
  text: z.string().trim().min(1, "Message cannot be empty").max(500),
});

export function createMessagesRouter(config) {
  const router = Router();
  router.use(requireAuth(config.jwtSecret));

  router.get(
    "/thread/:friendId",
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const friendId = String(req.params.friendId);
      const users = sortedPair(uid, friendId);
      const f = await Friendship.findOne({ "users.0": users[0], "users.1": users[1], status: "ACCEPTED" });
      if (!f) throw new HttpError(403, "You must be accepted friends to view messages");

      const messages = await Message.find({
        $or: [
          { sender: uid, recipient: friendId },
          { sender: friendId, recipient: uid },
        ],
      })
        .sort({ createdAt: 1 })
        .limit(200)
        .lean();

      res.json({
        messages: messages.map((m) => ({
          id: String(m._id),
          sender: String(m.sender),
          recipient: String(m.recipient),
          isMine: String(m.sender) === uid,
          text: decryptNote(m.encryptedText, config.encryptionKey),
          createdAt: m.createdAt,
        })),
      });
    })
  );

  router.post(
    "/",
    validateBody(sendSchema),
    asyncHandler(async (req, res) => {
      const uid = String(req.userId);
      const { friendId, text } = req.body;
      const users = sortedPair(uid, friendId);
      const f = await Friendship.findOne({ "users.0": users[0], "users.1": users[1], status: "ACCEPTED" });
      if (!f) throw new HttpError(403, "You can only message accepted friends");

      const msg = await Message.create({
        sender: uid,
        recipient: friendId,
        encryptedText: encryptNote(text, config.encryptionKey),
      });

      const payload = {
        id: String(msg._id),
        sender: uid,
        recipient: friendId,
        text,
        createdAt: msg.createdAt,
      };
      emitToUsers([uid, friendId], "message", payload);

      res.status(201).json({ message: { ...payload, isMine: true } });
    })
  );

  return router;
}
