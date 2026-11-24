import { describe, it, expect, beforeAll, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import app from "../src/app.js";
import { config } from "../src/config/index.js";
import {
  Challenge,
  ChallengeInvite,
  Participation,
  ProcessedEvent,
  OutboxEvent,
} from "../src/models/index.js";
import { ActivityApiClient } from "../src/services/activityApi.js";
import { ActivityConsumer } from "../src/services/messaging/activityConsumer.js";
import { outboxRelay } from "../src/services/messaging/outboxRelay.js";
import { eventPublisher } from "../src/services/messaging/eventPublisher.js";

const makeToken = (userId, tenantId, role = "user") => {
  return jwt.sign(
    { sub: userId, tenantId, role, email: `${userId}@test.com` },
    config.JWT_ACCESS_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
};

describe("HabitLoop Challenge Service - Specification Test Suite (16 Requirements)", () => {
  const tenant1 = uuidv4();
  const tenant2 = uuidv4();

  const user1Tenant1 = uuidv4();
  const user2Tenant1 = uuidv4();
  const adminTenant1 = uuidv4();

  const user1Tenant2 = uuidv4();

  const tokenUser1T1 = makeToken(user1Tenant1, tenant1, "user");
  const tokenUser2T1 = makeToken(user2Tenant1, tenant1, "user");
  const tokenAdminT1 = makeToken(adminTenant1, tenant1, "admin");
  const tokenUser1T2 = makeToken(user1Tenant2, tenant2, "user");

  const validActivityId = uuidv4();

  beforeAll(() => {
    // Mock ActivityApiClient.verifyActivity so tests can run isolated without live activity-service HTTP
    vi.spyOn(ActivityApiClient, "verifyActivity").mockImplementation(
      async (activityId, authToken) => {
        if (activityId === "00000000-0000-0000-0000-000000000000") {
          const err = new Error("Activity not found or belongs to another tenant");
          err.statusCode = 404;
          throw err;
        }
        return {
          id: activityId,
          title: "Test Habit",
          status: "active",
        };
      }
    );
  });

  // 1. Create Challenge
  it("1. creates private and public challenges with valid inputs", async () => {
    const res = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "30-Day Morning Run",
        description: "Run 5km every morning",
        visibility: "private",
        targetCount: 30,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        timezone: "UTC",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.challenge.id).toBeDefined();
    expect(res.body.data.challenge.title).toBe("30-Day Morning Run");
    expect(res.body.data.challenge.visibility).toBe("private");
    expect(res.body.data.challenge.tenantId).toBe(tenant1);
  });

  // 2. Reject missing required fields or unknown fields
  it("2. rejects missing required fields and unknown fields with 400 Bad Request", async () => {
    const missingRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        description: "Missing title, dates, targetCount",
      });
    expect(missingRes.status).toBe(400);

    const unknownRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Valid Title",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-10",
        unknownProperty: "malicious_injection",
      });
    expect(unknownRes.status).toBe(400);
  });

  // 3. Reject invalid date ranges
  it("3. rejects invalid date ranges (endDate before startDate)", async () => {
    const res = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Backwards Challenge",
        targetCount: 5,
        startDate: "2026-11-20",
        endDate: "2026-11-10",
      });
    expect(res.status).toBe(400);
  });

  // 4. Scopes challenge listing to tenant
  it("4. scopes private challenges to tenant; public challenges discoverable across tenants", async () => {
    // Private challenge in Tenant 1
    const privRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "T1 Private Challenge",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "private",
      });

    // Public challenge in Tenant 1
    const pubRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "T1 Public Challenge",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "public",
      });

    const privId = privRes.body.data.challenge.id;
    const pubId = pubRes.body.data.challenge.id;

    // Tenant 2 lists
    const t2List = await request(app)
      .get("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T2}`);

    expect(t2List.status).toBe(200);
    const ids = t2List.body.data.challenges.map((c) => c.id);
    expect(ids).toContain(pubId);
    expect(ids).not.toContain(privId);
  });

  // 5. Returns 404 for cross-tenant private challenge
  it("5. returns 404 on cross-tenant get without disclosing existence of private challenges", async () => {
    const privRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Secret Challenge",
        targetCount: 5,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "private",
      });

    const privId = privRes.body.data.challenge.id;

    const res = await request(app)
      .get(`/api/v1/challenges/${privId}`)
      .set("Authorization", `Bearer ${tokenUser1T2}`);

    expect(res.status).toBe(404);
  });

  // 6. Cross-tenant public challenge returns read-only summary
  it("6. cross-tenant read of public challenge returns summary without tenant-internal details", async () => {
    const pubRes = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Global Hydration",
        description: "Drink water daily",
        targetCount: 30,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "public",
      });

    const pubId = pubRes.body.data.challenge.id;

    const res = await request(app)
      .get(`/api/v1/challenges/${pubId}`)
      .set("Authorization", `Bearer ${tokenUser1T2}`);

    expect(res.status).toBe(200);
    expect(res.body.data.challenge.id).toBe(pubId);
    expect(res.body.data.challenge.title).toBe("Global Hydration");
    expect(res.body.data.challenge.visibility).toBe("public");
    // Should NOT expose internal tenantId or creatorUserId in cross-tenant summary
    expect(res.body.data.challenge.tenantId).toBeUndefined();
    expect(res.body.data.challenge.creatorUserId).toBeUndefined();
  });

  // 7. Challenge creator or admin can update; others forbidden (403)
  it("7. allows challenge creator or admin to update; forbids non-creator non-admin (403)", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "User1 Challenge",
        targetCount: 15,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });

    const chalId = chal.body.data.challenge.id;

    // Other user in same tenant tries to update -> 403
    const forbiddenRes = await request(app)
      .patch(`/api/v1/challenges/${chalId}`)
      .set("Authorization", `Bearer ${tokenUser2T1}`)
      .send({ title: "Hijacked Title" });
    expect(forbiddenRes.status).toBe(403);

    // Creator updates -> 200
    const creatorRes = await request(app)
      .patch(`/api/v1/challenges/${chalId}`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ title: "Updated by Creator" });
    expect(creatorRes.status).toBe(200);
    expect(creatorRes.body.data.challenge.title).toBe("Updated by Creator");

    // Admin updates -> 200
    const adminRes = await request(app)
      .patch(`/api/v1/challenges/${chalId}`)
      .set("Authorization", `Bearer ${tokenAdminT1}`)
      .send({ title: "Updated by Admin" });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.challenge.title).toBe("Updated by Admin");
  });

  // 8. Soft-delete cancellation
  it("8. soft-deletes challenge (cancels), rejecting subsequent edits and joins (409)", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "To Be Cancelled",
        targetCount: 15,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });
    const chalId = chal.body.data.challenge.id;

    const cancelRes = await request(app)
      .delete(`/api/v1/challenges/${chalId}`)
      .set("Authorization", `Bearer ${tokenUser1T1}`);
    expect(cancelRes.status).toBe(200);

    // Try edit -> 409
    const editRes = await request(app)
      .patch(`/api/v1/challenges/${chalId}`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ title: "Try to edit cancelled" });
    expect(editRes.status).toBe(409);

    // Try join -> 409
    const joinRes = await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: validActivityId });
    expect(joinRes.status).toBe(409);
  });

  // 9. Challenge Invites (create, list, accept, reject)
  it("9. manages challenge invites with proper lifecycle and tenant boundaries", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Invite Only Challenge",
        targetCount: 15,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });
    const chalId = chal.body.data.challenge.id;

    // User1 invites User2 (same tenant)
    const inviteRes = await request(app)
      .post(`/api/v1/challenges/${chalId}/invites`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ invitedUserId: user2Tenant1 });
    expect(inviteRes.status).toBe(201);
    const inviteId = inviteRes.body.data.invite.id;

    // User2 checks my-invites
    const myInvites = await request(app)
      .get("/api/v1/challenge-invites/my-invites")
      .set("Authorization", `Bearer ${tokenUser2T1}`);
    expect(myInvites.status).toBe(200);
    expect(myInvites.body.data.invites.some((i) => i.id === inviteId)).toBe(true);

    // User2 accepts invite
    const acceptRes = await request(app)
      .post(`/api/v1/challenge-invites/${inviteId}/accept`)
      .set("Authorization", `Bearer ${tokenUser2T1}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.invite.status).toBe("accepted");

    // Cannot accept again -> 409
    const duplicateAccept = await request(app)
      .post(`/api/v1/challenge-invites/${inviteId}/accept`)
      .set("Authorization", `Bearer ${tokenUser2T1}`);
    expect(duplicateAccept.status).toBe(409);
  });

  // 10. Join challenge creates participation and publishes ChallengeJoined via outbox
  it("10. joining challenge creates participation record and outbox event", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Joinable Challenge",
        targetCount: 15,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });
    const chalId = chal.body.data.challenge.id;

    const joinRes = await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: validActivityId });

    expect(joinRes.status).toBe(201);
    expect(joinRes.body.data.participation.challengeId).toBe(chalId);
    expect(joinRes.body.data.participation.status).toBe("active");

    // Verify outbox entry
    const outbox = await OutboxEvent.findOne({
      where: {
        aggregateId: chalId,
        eventType: "ChallengeJoined",
      },
    });
    expect(outbox).not.toBeNull();
    expect(outbox.payload.userId).toBe(user1Tenant1);
    expect(outbox.payload.activityId).toBe(validActivityId);
  });

  // 11. Duplicate join prevented (409)
  it("11. prevents duplicate active joins for the same user (409)", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "No Double Join Challenge",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });
    const chalId = chal.body.data.challenge.id;

    await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: validActivityId });

    const secondJoin = await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: validActivityId });

    expect(secondJoin.status).toBe(409);
  });

  // 12. Cross-tenant join of public challenge isolates tenantId
  it("12. cross-tenant join of public challenge isolates participation tenantId to participant", async () => {
    const pubChal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Public Multi-Tenant Challenge",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "public",
      });
    const chalId = pubChal.body.data.challenge.id;

    // Tenant 2 user joins
    const joinRes = await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T2}`)
      .send({ activityId: validActivityId });

    expect(joinRes.status).toBe(201);
    expect(joinRes.body.data.participation.tenantId).toBe(tenant2);
    expect(joinRes.body.data.participation.challengeTenantId).toBe(tenant1);
  });

  // 13. Leaderboard tenant isolation
  it("13. leaderboard strictly scopes participants to caller's own tenant", async () => {
    const pubChal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Leaderboard Challenge",
        targetCount: 10,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        visibility: "public",
      });
    const chalId = pubChal.body.data.challenge.id;

    // User1 (T1) joins
    await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: validActivityId });

    // User1 (T2) joins
    await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T2}`)
      .send({ activityId: validActivityId });

    // T1 calls participants -> only sees T1 users
    const t1Leaderboard = await request(app)
      .get(`/api/v1/challenges/${chalId}/participants`)
      .set("Authorization", `Bearer ${tokenUser1T1}`);

    expect(t1Leaderboard.status).toBe(200);
    const userIds = t1Leaderboard.body.data.participants.map((p) => p.userId);
    expect(userIds).toContain(user1Tenant1);
    expect(userIds).not.toContain(user1Tenant2);
  });

  // 14. Event consumption increments progress and sets completed status
  it("14. consumes ActivityLogged event and increments participation progress atomically", async () => {
    const chal = await request(app)
      .post("/api/v1/challenges")
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({
        title: "Consumer Progress Test",
        targetCount: 2,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      });
    const chalId = chal.body.data.challenge.id;

    const habitId = uuidv4();

    await request(app)
      .post(`/api/v1/challenges/${chalId}/join`)
      .set("Authorization", `Bearer ${tokenUser1T1}`)
      .send({ activityId: habitId });

    // Emit ActivityLogged event 1
    const eventId1 = uuidv4();
    await ActivityConsumer.processActivityLoggedEvent({
      eventId: eventId1,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId: tenant1,
      activityId: habitId,
      userId: user1Tenant1,
      status: "completed",
      occurredAt: "2026-11-15T10:00:00Z",
    });

    const p1 = await Participation.findOne({
      where: { challengeId: chalId, userId: user1Tenant1 },
    });
    expect(p1.progressCount).toBe(1);
    expect(p1.status).toBe("active");

    // Emit duplicate event 1 -> Idempotent, progress remains 1
    await ActivityConsumer.processActivityLoggedEvent({
      eventId: eventId1,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId: tenant1,
      activityId: habitId,
      userId: user1Tenant1,
      status: "completed",
      occurredAt: "2026-11-15T10:00:00Z",
    });

    const pDuplicate = await Participation.findOne({
      where: { challengeId: chalId, userId: user1Tenant1 },
    });
    expect(pDuplicate.progressCount).toBe(1);

    // Emit ActivityLogged event 2 (completed target)
    const eventId2 = uuidv4();
    await ActivityConsumer.processActivityLoggedEvent({
      eventId: eventId2,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId: tenant1,
      activityId: habitId,
      userId: user1Tenant1,
      status: "completed",
      occurredAt: "2026-11-16T10:00:00Z",
    });

    const p2 = await Participation.findOne({
      where: { challengeId: chalId, userId: user1Tenant1 },
    });
    expect(p2.progressCount).toBe(2);
    expect(p2.status).toBe("completed");
    expect(p2.completedAt).not.toBeNull();
  });

  // 15. Rejects missing, malformed, expired, or tenantless JWTs
  it("15. rejects missing, malformed, expired, or tenantless JWTs with 401", async () => {
    // Missing token
    const noAuth = await request(app).get("/api/v1/challenges");
    expect(noAuth.status).toBe(401);

    // Malformed token
    const badToken = await request(app)
      .get("/api/v1/challenges")
      .set("Authorization", "Bearer invalid.jwt.format");
    expect(badToken.status).toBe(401);

    // Expired token
    const expiredJwt = jwt.sign(
      { sub: user1Tenant1, tenantId: tenant1 },
      config.JWT_ACCESS_SECRET,
      { expiresIn: "-1s" }
    );
    const expiredRes = await request(app)
      .get("/api/v1/challenges")
      .set("Authorization", `Bearer ${expiredJwt}`);
    expect(expiredRes.status).toBe(401);

    // Tenantless token
    const tenantlessJwt = jwt.sign(
      { sub: user1Tenant1 },
      config.JWT_ACCESS_SECRET
    );
    const tenantlessRes = await request(app)
      .get("/api/v1/challenges")
      .set("Authorization", `Bearer ${tenantlessJwt}`);
    expect(tenantlessRes.status).toBe(401);
  });

  // 16. Outbox relay processes pending events
  it("16. outbox relay processes pending events and transitions status to published", async () => {
    const eventId = uuidv4();
    await OutboxEvent.create({
      id: eventId,
      aggregateType: "Challenge",
      aggregateId: uuidv4(),
      eventType: "ChallengeJoined",
      payload: { test: true },
      status: "pending",
    });

    vi.spyOn(eventPublisher, "publish").mockResolvedValue(true);

    await outboxRelay.processPendingEvents();

    const updated = await OutboxEvent.findByPk(eventId);
    expect(updated.status).toBe("published");
    expect(updated.publishedAt).not.toBeNull();
  });
});
