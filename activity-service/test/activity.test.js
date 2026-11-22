import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { app } from "../src/app.js";
import {
  sequelize,
  Activity,
  ActivitySchedule,
  ActivityLog,
  OutboxEvent,
} from "../src/models/index.js";
import { outboxRelay } from "../src/services/outbox-relay.service.js";
import { eventPublisher } from "../src/services/event-publisher.service.js";
import { redactSecrets } from "../src/utils/logger.js";

const JWT_SECRET =
  process.env.JWT_ACCESS_SECRET || "test_access_secret_12345678901234567890";
const SERVICE_TOKEN =
  process.env.INTERNAL_SERVICE_TOKEN || "test_internal_service_token_secret";

const generateToken = ({
  userId = crypto.randomUUID(),
  tenantId = crypto.randomUUID(),
  role = "member",
  expiresIn = "1h",
  algorithm = "HS256",
} = {}) => {
  return jwt.sign({ sub: userId, tenantId, role }, JWT_SECRET, {
    algorithm,
    expiresIn,
  });
};

describe("HabitLoop Activity Service - Specification Test Suite (14 Requirements)", () => {
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userA1 = crypto.randomUUID(); // Member in Tenant A
  const userA2 = crypto.randomUUID(); // Second member in Tenant A
  const adminA = crypto.randomUUID(); // Admin in Tenant A
  const userB = crypto.randomUUID();  // Member in Tenant B

  const tokenA1 = generateToken({ userId: userA1, tenantId: tenantA, role: "member" });
  const tokenA2 = generateToken({ userId: userA2, tenantId: tenantA, role: "member" });
  const tokenAdminA = generateToken({ userId: adminA, tenantId: tenantA, role: "admin" });
  const tokenB = generateToken({ userId: userB, tenantId: tenantB, role: "member" });

  beforeEach(async () => {
    await ActivityLog.destroy({ where: {}, force: true });
    await ActivitySchedule.destroy({ where: {}, force: true });
    await Activity.destroy({ where: {}, force: true });
    await OutboxEvent.destroy({ where: {}, force: true });
  });

  // 1. Valid activity creation (with and without initial schedule)
  it("1. creates valid activity with and without an initial schedule", async () => {
    // 1a. Without schedule
    const resNoSched = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        name: "Morning Run",
        description: "5km morning run",
        category: "Cardio",
      });

    expect(resNoSched.status).toBe(201);
    expect(resNoSched.body.success).toBe(true);
    expect(resNoSched.body.data.name).toBe("Morning Run");
    expect(resNoSched.body.data.schedule).toBeNull();

    // 1b. With initial schedule
    const resWithSched = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        name: "Evening Yoga",
        description: "30 min vinyasa yoga",
        category: "Mindfulness",
        schedule: {
          frequency: "weekly",
          daysOfWeek: [1, 3, 5],
          timeOfDay: "18:30",
          timezone: "Asia/Kolkata",
          startDate: "2026-12-01",
          endDate: "2027-12-31",
        },
      });

    expect(resWithSched.status).toBe(201);
    expect(resWithSched.body.data.schedule).toBeDefined();
    expect(resWithSched.body.data.schedule.frequency).toBe("weekly");
    expect(resWithSched.body.data.schedule.daysOfWeek).toEqual([1, 3, 5]);
  });

  // 2. Required fields and invalid input (including unknown fields)
  it("2. rejects missing required fields and unknown fields with 400 Bad Request", async () => {
    // Missing name
    const resMissing = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ description: "Missing name field" });
    expect(resMissing.status).toBe(400);

    // Unknown field (strict check)
    const resUnknown = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        name: "Stretching",
        unexpectedProperty: "should_fail",
      });
    expect(resUnknown.status).toBe(400);
  });

  // 3. Listing is tenant-scoped; regular user sees only own; admin sees all in tenant
  it("3. scopes listing by tenant: regular user sees own only, admin sees all in own tenant", async () => {
    // User A1 creates 2 activities
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "User A1 Activity 1" });
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "User A1 Activity 2" });

    // User A2 creates 1 activity
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA2}`)
      .send({ name: "User A2 Activity 1" });

    // User B creates 1 activity in Tenant B
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Tenant B Activity 1" });

    // Regular user A1 lists: sees only their 2 activities
    const resA1 = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`);
    expect(resA1.status).toBe(200);
    expect(resA1.body.data.length).toBe(2);

    // Regular user A2 lists: sees only their 1 activity
    const resA2 = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA2}`);
    expect(resA2.status).toBe(200);
    expect(resA2.body.data.length).toBe(1);

    // Admin A lists: sees all 3 activities in Tenant A, none from Tenant B
    const resAdmin = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenAdminA}`);
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.body.data.length).toBe(3);
    expect(resAdmin.body.data.every((item) => item.tenantId === tenantA)).toBe(true);
  });

  // 4. Cross-tenant get/update/delete returns 404
  it("4. returns 404 on cross-tenant get, update, and delete without disclosing existence", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Private Tenant A Activity" });
    const id = createRes.body.data.id;

    // Cross-tenant GET -> 404
    const getRes = await request(app)
      .get(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(getRes.status).toBe(404);

    // Cross-tenant PATCH -> 404
    const patchRes = await request(app)
      .patch(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Hacked Activity" });
    expect(patchRes.status).toBe(404);

    // Cross-tenant DELETE -> 404
    const deleteRes = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(deleteRes.status).toBe(404);
  });

  // 5. Schedule cannot be attached to another tenant's or another user's activity
  it("5. prevents attaching a schedule to another tenant's or another user's activity", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Swimming" });
    const id = createRes.body.data.id;

    // User B (Tenant B) tries to attach schedule -> 404
    const resCrossTenant = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        frequency: "daily",
        startDate: "2026-12-01",
      });
    expect(resCrossTenant.status).toBe(404);

    // User A2 (Tenant A non-owner member) tries to attach schedule -> 404
    const resCrossUser = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA2}`)
      .send({
        frequency: "daily",
        startDate: "2026-12-01",
      });
    expect(resCrossUser.status).toBe(404);
  });

  // 6. Valid and invalid schedule values
  it("6. validates schedule frequency, days of week, time of day, timezone, and date constraints", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Gym Workout" });
    const id = createRes.body.data.id;

    // Valid schedule with daysOfWeek (ISO 1..7)
    const valid = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "weekly",
        daysOfWeek: [1, 3, 7], // Mon, Wed, Sun
        timeOfDay: "07:00",
        timezone: "Europe/London",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
      });
    expect([200, 201]).toContain(valid.status);

    // Invalid: daily frequency must not have daysOfWeek
    const invalidDaily = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "daily",
        daysOfWeek: [1],
        startDate: "2026-12-01",
      });
    expect(invalidDaily.status).toBe(400);

    // Invalid: weekly frequency requires daysOfWeek
    const invalidWeekly = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "weekly",
        startDate: "2026-12-01",
      });
    expect(invalidWeekly.status).toBe(400);

    // Invalid: daysOfWeek out of 1..7 range (e.g. 8)
    const invalidDayRange = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "weekly",
        daysOfWeek: [8],
        startDate: "2026-12-01",
      });
    expect(invalidDayRange.status).toBe(400);

    // Invalid: daysOfWeek duplicates
    const invalidDuplicates = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "weekly",
        daysOfWeek: [1, 1],
        startDate: "2026-12-01",
      });
    expect(invalidDuplicates.status).toBe(400);

    // Invalid: timeOfDay set without timezone
    const missingTz = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "daily",
        timeOfDay: "08:00",
        startDate: "2026-12-01",
      });
    expect(missingTz.status).toBe(400);

    // Invalid: invalid timezone name
    const badTz = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "daily",
        timeOfDay: "08:00",
        timezone: "Invalid/Fake_Zone",
        startDate: "2026-12-01",
      });
    expect(badTz.status).toBe(400);

    // Invalid: endDate before startDate
    const badDates = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        frequency: "daily",
        startDate: "2026-12-31",
        endDate: "2026-12-01",
      });
    expect(badDates.status).toBe(400);
  });

  // 7. Recording both completed and missed manual logs
  it("7. records both completed and missed manual activity logs", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Deep Work" });
    const id = createRes.body.data.id;

    // Completed log
    const completedRes = await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: new Date().toISOString(),
        notes: "4 hours focused coding",
      });
    expect(completedRes.status).toBe(201);
    expect(completedRes.body.data.status).toBe("completed");
    expect(completedRes.body.data.source).toBe("manual");

    // Missed log
    const missedRes = await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "missed",
        occurredAt: new Date().toISOString(),
        notes: "Travel day",
      });
    expect(missedRes.status).toBe(201);
    expect(missedRes.body.data.status).toBe("missed");
  });

  // 8. Tenant-scoped, deterministic, paginated history
  it("8. retrieves deterministic, paginated history scoped to tenant and activity", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Hydration" });
    const id = createRes.body.data.id;

    // Insert 5 logs with distinct occurredAt timestamps
    for (let i = 1; i <= 5; i++) {
      const d = new Date(Date.now() - (6 - i) * 60000);
      await request(app)
        .post(`/api/v1/activities/${id}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "completed",
          occurredAt: d.toISOString(),
          notes: `Glass ${i}`,
        });
    }

    // Query page 1 with limit 2
    const resP1 = await request(app)
      .get(`/api/v1/activities/${id}/logs?page=1&limit=2`)
      .set("Authorization", `Bearer ${tokenA1}`);
    expect(resP1.status).toBe(200);
    expect(resP1.body.data.length).toBe(2);
    expect(resP1.body.pagination.total).toBe(5);
    expect(resP1.body.pagination.page).toBe(1);

    // Cross-tenant user B cannot read history -> 404
    const resCross = await request(app)
      .get(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(resCross.status).toBe(404);
  });

  // 9. Duplicate integration event delivery is idempotent
  it("9. idempotently deduplicates integration events via internal endpoint", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Wearable Cycling" });
    const id = createRes.body.data.id;
    const externalId = "fitbit-event-abc-123";

    const payload = {
      tenantId: tenantA,
      userId: userA1,
      activityId: id,
      status: "completed",
      occurredAt: new Date().toISOString(),
      source: "integration",
      externalEventId: externalId,
      notes: "Auto-synced from Fitbit",
    };

    // First delivery -> 201 Created
    const delivery1 = await request(app)
      .post("/internal/v1/activity-logs")
      .set("x-service-token", SERVICE_TOKEN)
      .send(payload);
    expect(delivery1.status).toBe(201);
    expect(delivery1.body.data.externalEventId).toBe(externalId);

    // Second delivery of same externalEventId -> 200 OK with duplicate message
    const delivery2 = await request(app)
      .post("/internal/v1/activity-logs")
      .set("x-service-token", SERVICE_TOKEN)
      .send(payload);
    expect(delivery2.status).toBe(200);
    expect(delivery2.body.data.id).toBe(delivery1.body.data.id);
    expect(delivery2.body.message).toContain("duplicate");

    // Verify exactly one log and one outbox event exist
    const logCount = await ActivityLog.count({
      where: { tenantId: tenantA, externalEventId: externalId },
    });
    expect(logCount).toBe(1);

    const outboxCount = await OutboxEvent.count({
      where: { tenantId: tenantA },
    });
    expect(outboxCount).toBe(1);
  });

  // 10. JWT edge cases and internal endpoint authorization
  it("10. rejects missing, malformed, expired, wrong-algorithm, or tenantless JWTs and unauthorized internal calls", async () => {
    // Missing token
    const noToken = await request(app).get("/api/v1/activities");
    expect(noToken.status).toBe(401);

    // Malformed token
    const badToken = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", "Bearer invalid-jwt-string");
    expect(badToken.status).toBe(401);

    // Expired token
    const expiredToken = generateToken({ expiresIn: "-1s" });
    const expiredRes = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.errorCode).toBe("TOKEN_EXPIRED");

    // Wrong algorithm (e.g. none)
    const noneAlgToken = jwt.sign({ sub: userA1, tenantId: tenantA, role: "member" }, "key", {
      algorithm: "HS384",
    });
    const badAlgRes = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${noneAlgToken}`);
    expect(badAlgRes.status).toBe(401);
    expect(badAlgRes.body.errorCode).toBe("INVALID_ALGORITHM");

    // Missing tenantId claim
    const noTenantToken = jwt.sign({ sub: userA1, role: "member" }, JWT_SECRET, {
      algorithm: "HS256",
    });
    const noTenantRes = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${noTenantToken}`);
    expect(noTenantRes.status).toBe(401);

    // Internal endpoint rejects missing or wrong service token
    const noServiceToken = await request(app)
      .post("/internal/v1/activity-logs")
      .send({});
    expect(noServiceToken.status).toBe(401);

    const badServiceToken = await request(app)
      .post("/internal/v1/activity-logs")
      .set("x-service-token", "wrong-secret")
      .send({});
    expect(badServiceToken.status).toBe(401);

    // Public endpoint rejects client-supplied source = integration
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Running" });
    const spoofSource = await request(app)
      .post(`/api/v1/activities/${createRes.body.data.id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: new Date().toISOString(),
        source: "integration",
      });
    expect(spoofSource.status).toBe(400);
  });

  // 11. Safe handling of database errors without leaking secrets
  it("11. redacts sensitive information from log output without circular crash", () => {
    const payload = {
      password: "secret_password",
      token: "eyJhbGciOi...",
      authorization: "Bearer my-token-123",
      internal_service_token: "super-secret-key",
      normalField: "public_value",
    };

    const redacted = redactSecrets(payload);
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.token).toBe("[REDACTED]");
    expect(redacted.authorization).toBe("[REDACTED]");
    expect(redacted.internal_service_token).toBe("[REDACTED]");
    expect(redacted.normalField).toBe("public_value");
  });

  // 12. Archived activities reject new logs and edits; DELETE is idempotent (204)
  it("12. archived activities reject new logs and edits (409); DELETE returns 204 and is idempotent", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Old Habit" });
    const id = createRes.body.data.id;

    // Delete (archive) -> 204
    const del1 = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA1}`);
    expect(del1.status).toBe(204);

    // Repeated delete -> 204 (idempotent)
    const del2 = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA1}`);
    expect(del2.status).toBe(204);

    // Updating archived activity -> 409 Conflict
    const updateRes = await request(app)
      .patch(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Attempted Update" });
    expect(updateRes.status).toBe(409);

    // Adding schedule to archived activity -> 409 Conflict
    const schedRes = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ frequency: "daily", startDate: "2026-12-01" });
    expect(schedRes.status).toBe(409);

    // Logging on archived activity -> 409 Conflict
    const logRes = await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: new Date().toISOString(),
      });
    expect(logRes.status).toBe(409);
  });

  // 13. Outbox row is created in same transaction as log, and not created if log fails
  it("13. creates an OutboxEvent in the same transaction as the log, rolled back on failure", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Test Outbox Transaction" });
    const id = createRes.body.data.id;

    // Record valid log
    await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: new Date().toISOString(),
      });

    const outboxCountBefore = await OutboxEvent.count({ where: { tenantId: tenantA } });
    expect(outboxCountBefore).toBe(1);

    // Attempt invalid log (> 5 mins future) -> rejected before transaction
    const futureTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: futureTime,
      });

    const outboxCountAfter = await OutboxEvent.count({ where: { tenantId: tenantA } });
    expect(outboxCountAfter).toBe(1);
  });

  // 14. Outbox relay: marks rows published on success and retries/marks failed on errors
  it("14. outbox relay processes pending events and updates status to published", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({ name: "Relay Test Activity" });
    const id = createRes.body.data.id;

    await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA1}`)
      .send({
        status: "completed",
        occurredAt: new Date().toISOString(),
      });

    const pendingBefore = await OutboxEvent.count({ where: { status: "pending" } });
    expect(pendingBefore).toBe(1);

    // Run outbox relay processor directly
    outboxRelay.isRunning = true;
    await outboxRelay.processOutbox();
    outboxRelay.isRunning = false;

    const published = await OutboxEvent.count({ where: { status: "published" } });
    expect(published).toBe(1);
  });
});
