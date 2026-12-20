import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { createApp } from "../src/app.js";

const testConfig = {
  nodeEnv: "test",
  jwtSecret: "test-secret-key-at-least-32-characters-long",
  encryptionKey: "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
  clientOrigin: "*",
  maxPendingPerPair: 2,
};

test("End-to-end mutual confirmation, idempotency, anti-spam cap, and settlement", async () => {
  let mongo;
  try {
    mongo = await MongoMemoryServer.create();
  } catch (err) {
    console.log("[SKIP] mongodb-memory-server binary unavailable:", err.message);
    return;
  }

  await connectDB(mongo.getUri());
  const app = createApp(testConfig);

  try {
    // 1. Register two users
    const rA = await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@test.com",
      handle: "alice_t",
      password: "password123",
    });
    assert.equal(rA.status, 201);

    const rB = await request(app).post("/api/auth/register").send({
      name: "Bob",
      email: "bob@test.com",
      handle: "bob_t",
      password: "password123",
    });
    assert.equal(rB.status, 201);

    const authA = { Authorization: `Bearer ${rA.body.token}` };
    const authB = { Authorization: `Bearer ${rB.body.token}` };

    // 2. Connect friends
    const fr = await request(app).post("/api/friends/request").set(authA).send({ identifier: "bob_t" });
    assert.equal(fr.status, 201);
    const accept = await request(app)
      .patch(`/api/friends/${fr.body.friendshipId}/respond`)
      .set(authB)
      .send({ action: "accept" });
    assert.equal(accept.status, 200);

    // 3. Create entry with idempotency key (replay must NOT duplicate)
    const e1 = await request(app)
      .post("/api/entries")
      .set({ ...authA, "Idempotency-Key": "idem-1" })
      .send({
        friendId: rB.body.user.id,
        direction: "THEY_OWE_ME",
        amountRupees: 250,
        category: "Food",
        note: "Lunch cash split",
      });
    assert.equal(e1.status, 201);
    assert.equal(e1.body.entry.status, "PENDING");
    assert.equal(e1.body.entry.note, "Lunch cash split");

    const e1Replay = await request(app)
      .post("/api/entries")
      .set({ ...authA, "Idempotency-Key": "idem-1" })
      .send({
        friendId: rB.body.user.id,
        direction: "THEY_OWE_ME",
        amountRupees: 250,
        category: "Food",
        note: "Lunch cash split",
      });
    assert.equal(e1Replay.status, 201);
    assert.equal(e1Replay.body.replayed, true);
    assert.equal(e1Replay.body.entry.id, e1.body.entry.id);

    // 4. Creator cannot self-confirm
    const selfConfirm = await request(app)
      .patch(`/api/entries/${e1.body.entry.id}/action`)
      .set(authA)
      .send({ action: "confirm" });
    assert.equal(selfConfirm.status, 403);

    // 5. Anti-spam cap (maxPendingPerPair = 2 in testConfig)
    const e2 = await request(app)
      .post("/api/entries")
      .set(authA)
      .send({ friendId: rB.body.user.id, direction: "THEY_OWE_ME", amountRupees: 50 });
    assert.equal(e2.status, 201);

    const e3Blocked = await request(app)
      .post("/api/entries")
      .set(authA)
      .send({ friendId: rB.body.user.id, direction: "THEY_OWE_ME", amountRupees: 100 });
    assert.equal(e3Blocked.status, 429);

    // 6. Bob confirms e1 -> now counts in summary
    const confirmed = await request(app)
      .patch(`/api/entries/${e1.body.entry.id}/action`)
      .set(authB)
      .send({ action: "confirm" });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.entry.status, "CONFIRMED");

    const sumA = await request(app).get("/api/summary/dashboard").set(authA);
    assert.equal(sumA.body.kpis.toReceivePaise, 25000);

    // 7. Mutual settlement: Bob marks settled, Alice confirms paid
    const reqSettle = await request(app)
      .patch(`/api/entries/${e1.body.entry.id}/action`)
      .set(authB)
      .send({ action: "request_settle" });
    assert.equal(reqSettle.body.entry.status, "SETTLE_REQUESTED");

    const confirmSettle = await request(app)
      .patch(`/api/entries/${e1.body.entry.id}/action`)
      .set(authA)
      .send({ action: "confirm_settle" });
    assert.equal(confirmSettle.body.entry.status, "SETTLED");

    const sumAfter = await request(app).get("/api/summary/dashboard").set(authA);
    assert.equal(sumAfter.body.kpis.toReceivePaise, 0);
  } finally {
    await disconnectDB();
    await mongo.stop();
  }
});
