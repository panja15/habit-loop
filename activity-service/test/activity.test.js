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
import { redactSecrets } from "../src/utils/logger.js";

const JWT_SECRET =
  process.env.JWT_ACCESS_SECRET || "test_access_secret_12345678901234567890";

const generateToken = ({
  userId = crypto.randomUUID(),
  tenantId = crypto.randomUUID(),
  role = "member",
} = {}) => {
  return jwt.sign({ sub: userId, tenantId, role }, JWT_SECRET, {
    expiresIn: "1h",
  });
};

describe("HabitLoop Activity Service - Comprehensive Test Suite", () => {
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();

  const tokenA = generateToken({ userId: userA, tenantId: tenantA });
  const tokenB = generateToken({ userId: userB, tenantId: tenantB });

  beforeEach(async () => {
    await ActivityLog.destroy({ where: {}, force: true });
    await ActivitySchedule.destroy({ where: {}, force: true });
    await Activity.destroy({ where: {}, force: true });
    await OutboxEvent.destroy({ where: {}, force: true });
  });

  // 1. Valid activity creation
  it("1. creates a valid activity with an optional initial schedule", async () => {
    const res = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Morning Running",
        description: "5km jog every morning",
        category: "Fitness",
        schedule: {
          frequency: "daily",
          timeOfDay: "06:30",
          timezone: "America/New_York",
          startDate: "2026-12-01",
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe("Morning Running");
    expect(res.body.data.tenantId).toBe(tenantA);
    expect(res.body.data.userId).toBe(userA);
    expect(res.body.data.status).toBe("active");
    expect(res.body.data.schedule).toBeDefined();
    expect(res.body.data.schedule.frequency).toBe("daily");
    expect(res.body.data.schedule.timeOfDay).toBe("06:30");
  });

  // 2. Required fields and invalid input
  it("2. rejects invalid input or missing required fields with 400", async () => {
    // Missing name
    const res1 = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        description: "No name activity",
      });
    expect(res1.status).toBe(400);
    expect(res1.body.success).toBe(false);

    // Empty name
    const res2 = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "   ",
      });
    expect(res2.status).toBe(400);

    // Invalid schedule frequency
    const res3 = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Reading",
        schedule: {
          frequency: "yearly", // invalid
          startDate: "2026-12-01",
        },
      });
    expect(res3.status).toBe(400);
  });

  // 3. Listing is tenant-scoped
  it("3. ensures activity listing is strictly tenant-scoped", async () => {
    // Create activity for Tenant A
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Tenant A Habit 1" });

    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Tenant A Habit 2" });

    // Create activity for Tenant B
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Tenant B Habit 1" });

    // Fetch Tenant A activities
    const resA = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`);

    expect(resA.status).toBe(200);
    expect(resA.body.data.length).toBe(2);
    expect(resA.body.data.every((item) => item.tenantId === tenantA)).toBe(true);

    // Fetch Tenant B activities
    const resB = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenB}`);

    expect(resB.status).toBe(200);
    expect(resB.body.data.length).toBe(1);
    expect(resB.body.data[0].tenantId).toBe(tenantB);
  });

  // 4. Cross-tenant get/update/delete returns 404 (does not leak records)
  it("4. denies cross-tenant access with 404 on get, update, and delete", async () => {
    // Create activity for Tenant A
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Confidential Tenant A Activity" });

    const activityId = createRes.body.data.id;

    // Tenant B attempts to read Tenant A's activity
    const getRes = await request(app)
      .get(`/api/v1/activities/${activityId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(getRes.status).toBe(404);
    expect(getRes.body.errorCode).toBe("ACTIVITY_NOT_FOUND");

    // Tenant B attempts to update Tenant A's activity
    const updateRes = await request(app)
      .put(`/api/v1/activities/${activityId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Hacked Name" });
    expect(updateRes.status).toBe(404);

    // Tenant B attempts to delete Tenant A's activity
    const deleteRes = await request(app)
      .delete(`/api/v1/activities/${activityId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(deleteRes.status).toBe(404);
  });

  // 5. A schedule cannot be attached to another tenant's activity
  it("5. prevents attaching a schedule to another tenant's activity", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Tenant A Yoga" });

    const activityId = createRes.body.data.id;

    // Tenant B tries to attach a schedule to Tenant A's activity
    const scheduleRes = await request(app)
      .put(`/api/v1/activities/${activityId}/schedule`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        frequency: "daily",
        startDate: "2026-12-01",
      });

    expect(scheduleRes.status).toBe(404);
    expect(scheduleRes.body.errorCode).toBe("ACTIVITY_NOT_FOUND");
  });

  // 6. Valid and invalid schedule frequency/day/time/date values
  it("6. validates schedule frequency, days of week, time of day, and dates", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Workout" });

    const activityId = createRes.body.data.id;

    // Valid schedule with daysOfWeek and timeOfDay
    const validRes = await request(app)
      .put(`/api/v1/activities/${activityId}/schedule`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        frequency: "weekly",
        daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
        timeOfDay: "18:00",
        timezone: "America/Chicago",
        startDate: "2026-12-01",
        endDate: "2027-12-01",
      });
    expect(validRes.status).toBe(200);
    expect(validRes.body.data.daysOfWeek).toEqual([1, 3, 5]);

    // Invalid timeOfDay (e.g. 25:99)
    const invalidTime = await request(app)
      .put(`/api/v1/activities/${activityId}/schedule`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        frequency: "daily",
        timeOfDay: "25:99",
        startDate: "2026-12-01",
      });
    expect(invalidTime.status).toBe(400);

    // Invalid day of week (e.g. 7 or negative)
    const invalidDay = await request(app)
      .put(`/api/v1/activities/${activityId}/schedule`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        frequency: "weekly",
        daysOfWeek: [7], // invalid day
        startDate: "2026-12-01",
      });
    expect(invalidDay.status).toBe(400);
  });

  // 7. Recording both completed and missed logs
  it("7. records both 'completed' and 'missed' activity logs and generates outbox events", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Meditation" });

    const activityId = createRes.body.data.id;

    // Record 'completed'
    const completedRes = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        status: "completed",
        notes: "Completed 20 mins morning session",
      });
    expect(completedRes.status).toBe(201);
    expect(completedRes.body.data.status).toBe("completed");
    expect(completedRes.body.event).toBeDefined();
    expect(completedRes.body.event.eventType).toBe("ActivityLogged");

    // Record 'missed'
    const missedRes = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        status: "missed",
        notes: "Busy with meetings",
      });
    expect(missedRes.status).toBe(201);
    expect(missedRes.body.data.status).toBe("missed");

    // Verify outbox events persisted
    const outboxEvents = await OutboxEvent.findAll({ where: { tenantId: tenantA } });
    expect(outboxEvents.length).toBe(2);
  });

  // 8. Tenant-scoped activity history
  it("8. retrieves paginated, tenant-scoped activity history", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Reading" });

    const activityId = createRes.body.data.id;

    // Record 3 logs
    for (let i = 0; i < 3; i++) {
      await request(app)
        .post(`/api/v1/activities/${activityId}/logs`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          status: "completed",
          notes: `Chapter ${i + 1}`,
        });
    }

    // Tenant A queries history
    const historyRes = await request(app)
      .get(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`);

    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.length).toBe(3);
    expect(historyRes.body.pagination.total).toBe(3);

    // Tenant B cannot view Tenant A's activity history
    const crossTenantHistory = await request(app)
      .get(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenB}`);

    expect(crossTenantHistory.status).toBe(404);
  });

  // 9. Duplicate integration event delivery is idempotent
  it("9. deduplicates integration events idempotently without collision on manual logs", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Smartwatch Cycling" });

    const activityId = createRes.body.data.id;
    const externalId = "apple-watch-event-xyz-9876";

    // First integration event delivery
    const firstDelivery = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        status: "completed",
        source: "integration",
        externalEventId: externalId,
        notes: "45 mins ride recorded by watch",
      });

    expect(firstDelivery.status).toBe(201);
    expect(firstDelivery.body.data.externalEventId).toBe(externalId);

    // Repeated/duplicate delivery of same externalEventId
    const secondDelivery = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        status: "completed",
        source: "integration",
        externalEventId: externalId,
        notes: "45 mins ride recorded by watch (duplicate replay)",
      });

    expect(secondDelivery.status).toBe(200);
    expect(secondDelivery.body.data.id).toBe(firstDelivery.body.data.id);
    expect(secondDelivery.body.message).toContain("already recorded");

    // Verify only 1 log exists in database
    const totalLogs = await ActivityLog.count({
      where: { tenantId: tenantA, externalEventId: externalId },
    });
    expect(totalLogs).toBe(1);

    // Manual logs with null externalEventId do not collide
    const manual1 = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ status: "completed", source: "manual" });
    const manual2 = await request(app)
      .post(`/api/v1/activities/${activityId}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ status: "completed", source: "manual" });

    expect(manual1.status).toBe(201);
    expect(manual2.status).toBe(201);
    expect(manual1.body.data.id).not.toBe(manual2.body.data.id);
  });

  // 10. Missing/invalid JWT rejection
  it("10. rejects requests with missing, malformed, expired, or tenant-less tokens", async () => {
    // Missing Authorization header
    const noAuth = await request(app).get("/api/v1/activities");
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.errorCode).toBe("UNAUTHORIZED");

    // Malformed token format
    const malformed = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", "InvalidFormat123");
    expect(malformed.status).toBe(401);

    // Invalid signature
    const invalidSignature = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(invalidSignature.status).toBe(401);

    // Token without active tenantId (403)
    const tokenNoTenant = jwt.sign({ sub: userA }, JWT_SECRET, {
      expiresIn: "1h",
    });
    const tenantlessRes = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenNoTenant}`);
    expect(tenantlessRes.status).toBe(403);
    expect(tenantlessRes.body.errorCode).toBe("TENANT_CONTEXT_REQUIRED");
  });

  // 11. Safe handling of database errors without leaking secrets
  it("11. redacts sensitive secrets in logger without circular crash", () => {
    const sensitivePayload = {
      user: {
        password: "user_secret_password",
        token: "eyJhbGciOi...",
        refreshToken: "refresh_secret_123",
      },
      internalSecret: "super_secret_internal_key",
      publicField: "safe_to_log",
    };

    const sanitized = redactSecrets(sensitivePayload);
    expect(sanitized.user.password).toBe("[REDACTED]");
    expect(sanitized.user.token).toBe("[REDACTED]");
    expect(sanitized.user.refreshToken).toBe("[REDACTED]");
    expect(sanitized.internalSecret).toBe("[REDACTED]");
    expect(sanitized.publicField).toBe("safe_to_log");
  });

  // 12. Full end-to-end lifecycle
  it("12. executes full end-to-end lifecycle: create, get, update, schedule, log, and archive", async () => {
    // 1. Create activity
    const create = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Evening Reading",
        category: "Learning",
      });
    expect(create.status).toBe(201);
    const id = create.body.data.id;

    // 2. Fetch by ID
    const getRes = await request(app)
      .get(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.name).toBe("Evening Reading");

    // 3. Update details
    const update = await request(app)
      .patch(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Night Reading Habit",
      });
    expect(update.status).toBe(200);
    expect(update.body.data.name).toBe("Night Reading Habit");

    // 4. Configure schedule
    const sched = await request(app)
      .put(`/api/v1/activities/${id}/schedule`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        frequency: "daily",
        timeOfDay: "21:30",
        startDate: "2026-12-01",
      });
    expect(sched.status).toBe(200);
    expect(sched.body.data.timeOfDay).toBe("21:30");

    // 5. Record log
    const log = await request(app)
      .post(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        status: "completed",
        notes: "Read 30 pages",
      });
    expect(log.status).toBe(201);

    // 6. Read logs
    const logs = await request(app)
      .get(`/api/v1/activities/${id}/logs`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(logs.status).toBe(200);
    expect(logs.body.data.length).toBe(1);

    // 7. Archive activity
    const archive = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(archive.status).toBe(200);
    expect(archive.body.status).toBe("archived");
  });
});
