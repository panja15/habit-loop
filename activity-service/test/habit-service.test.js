import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { app } from "../src/app.js";
import {
  sequelize,
  Habit,
  HabitSchedule,
  ActivityLog,
} from "../src/models/index.js";

const JWT_SECRET =
  process.env.JWT_ACCESS_SECRET || "test_access_secret_12345678901234567890";

const generateToken = ({
  userId = crypto.randomUUID(),
  tenantId = crypto.randomUUID(),
  role = "member",
  expiresIn = "1h",
} = {}) => {
  return jwt.sign({ sub: userId, tenantId, role }, JWT_SECRET, {
    expiresIn,
  });
};

describe("HabitLoop Activity Service - Specification Test Suite", () => {
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userA1 = crypto.randomUUID();
  const userA2 = crypto.randomUUID(); // Second user in Tenant A
  const userB = crypto.randomUUID();

  const tokenA1 = generateToken({ userId: userA1, tenantId: tenantA });
  const tokenA2 = generateToken({ userId: userA2, tenantId: tenantA });
  const tokenB = generateToken({ userId: userB, tenantId: tenantB });

  beforeEach(async () => {
    await ActivityLog.destroy({ where: {}, force: true });
    await HabitSchedule.destroy({ where: {}, force: true });
    await Habit.destroy({ where: {}, force: true });
  });

  // ==========================================
  // 1. Authentication
  // ==========================================
  describe("1. Authentication", () => {
    it("rejects requests with missing JWT with 401", async () => {
      const res = await request(app).get("/api/v1/activities");
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("UNAUTHORIZED");
    });

    it("rejects requests with invalid JWT with 401", async () => {
      const res = await request(app)
        .get("/api/v1/activities")
        .set("Authorization", "Bearer invalid.token.payload");
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("INVALID_TOKEN");
    });

    it("rejects requests with expired JWT with 401", async () => {
      const expiredToken = generateToken({
        userId: userA1,
        tenantId: tenantA,
        expiresIn: "-1s",
      });
      const res = await request(app)
        .get("/api/v1/activities")
        .set("Authorization", `Bearer ${expiredToken}`);
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("TOKEN_EXPIRED");
    });

    it("allows access with valid JWT", async () => {
      const res = await request(app)
        .get("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ==========================================
  // 2. Habit operations
  // ==========================================
  describe("2. Habit Operations", () => {
    it("creates a habit successfully under authenticated tenant and user", async () => {
      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          name: "Morning Hydration",
          description: "Drink 500ml water right after waking up",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe("Morning Hydration");
      expect(res.body.data.description).toBe("Drink 500ml water right after waking up");
      expect(res.body.data.status).toBe("active");
      expect(res.body.data.tenantId).toBe(tenantA);
      expect(res.body.data.userId).toBe(userA1);
    });

    it("retrieves a habit by ID", async () => {
      const createRes = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Daily Meditation" });

      const habitId = createRes.body.data.id;

      const getRes = await request(app)
        .get(`/api/v1/activities/${habitId}`)
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.success).toBe(true);
      expect(getRes.body.data.id).toBe(habitId);
      expect(getRes.body.data.name).toBe("Daily Meditation");
    });

    it("updates a habit successfully", async () => {
      const createRes = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Reading", description: "10 mins" });

      const habitId = createRes.body.data.id;

      const updateRes = await request(app)
        .put(`/api/v1/activities/${habitId}`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          name: "Reading Books",
          description: "20 mins per night",
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.success).toBe(true);
      expect(updateRes.body.data.name).toBe("Reading Books");
      expect(updateRes.body.data.description).toBe("20 mins per night");
    });

    it("archives a habit via soft archiving", async () => {
      const createRes = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Jogging" });

      const habitId = createRes.body.data.id;

      const deleteRes = await request(app)
        .delete(`/api/v1/activities/${habitId}`)
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.status).toBe("archived");

      const habit = await Habit.findByPk(habitId);
      expect(habit.status).toBe("archived");
    });

    it("rejects invalid input when creating a habit", async () => {
      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "   " }); // Empty string

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("rejects access to another user's habit", async () => {
      // userA1 creates a habit in Tenant A
      const createRes = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Alice's Secret Habit" });

      const habitId = createRes.body.data.id;

      // userA2 (different user in same tenant) attempts to read/update it
      const getRes = await request(app)
        .get(`/api/v1/activities/${habitId}`)
        .set("Authorization", `Bearer ${tokenA2}`);

      expect(getRes.status).toBe(404);

      const updateRes = await request(app)
        .put(`/api/v1/activities/${habitId}`)
        .set("Authorization", `Bearer ${tokenA2}`)
        .send({ name: "Hacked by User A2" });

      expect(updateRes.status).toBe(404);
    });

    it("rejects invalid habit UUID format with 400", async () => {
      const res = await request(app)
        .get("/api/v1/activities/not-a-valid-uuid")
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  // ==========================================
  // 3. Schedule operations
  // ==========================================
  describe("3. Schedule Operations", () => {
    let habitId;

    beforeEach(async () => {
      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Strength Training" });
      habitId = res.body.data.id;
    });

    it("creates a valid schedule", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "weekly",
          daysOfWeek: [1, 3, 5],
          startDate: "2026-12-01",
          endDate: "2027-12-01",
          reminderTime: "07:30",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.habitId).toBe(habitId);
      expect(res.body.data.frequency).toBe("weekly");
      expect(res.body.data.daysOfWeek).toEqual([1, 3, 5]);
      expect(res.body.data.reminderTime).toContain("07:30");
    });

    it("retrieves schedules for a habit", async () => {
      await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "daily",
          startDate: "2026-12-01",
        });

      const res = await request(app)
        .get(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].frequency).toBe("daily");
    });

    it("updates a schedule", async () => {
      const createRes = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "daily",
          startDate: "2026-12-01",
        });

      const scheduleId = createRes.body.data.id;

      const updateRes = await request(app)
        .put(`/api/v1/activities/${habitId}/schedules/${scheduleId}`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          reminderTime: "09:00",
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.reminderTime).toContain("09:00");
    });

    it("deletes a schedule", async () => {
      const createRes = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "daily",
          startDate: "2026-12-01",
        });

      const scheduleId = createRes.body.data.id;

      const deleteRes = await request(app)
        .delete(`/api/v1/activities/${habitId}/schedules/${scheduleId}`)
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);
    });

    it("rejects invalid frequency", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "biweekly", // Invalid
          startDate: "2026-12-01",
        });

      expect(res.status).toBe(400);
    });

    it("rejects invalid dates (endDate before startDate)", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          frequency: "daily",
          startDate: "2026-12-10",
          endDate: "2026-12-01", // Invalid
        });

      expect(res.status).toBe(400);
    });

    it("rejects schedule access across tenants", async () => {
      const scheduleRes = await request(app)
        .post(`/api/v1/activities/${habitId}/schedules`)
        .set("Authorization", `Bearer ${tokenB}`) // Tenant B
        .send({
          frequency: "daily",
          startDate: "2026-12-01",
        });

      expect(scheduleRes.status).toBe(404);
    });

    it("rejects invalid habit UUID in schedule route parameter with 400", async () => {
      const res = await request(app)
        .get("/api/v1/activities/invalid-uuid-format/schedules")
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("rejects invalid schedule UUID in schedule route parameter with 400", async () => {
      const res = await request(app)
        .put(`/api/v1/activities/${habitId}/schedules/invalid-schedule-uuid`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ reminderTime: "08:00" });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  // ==========================================
  // 4. Activity logs
  // ==========================================
  describe("4. Activity Logs", () => {
    let habitId;

    beforeEach(async () => {
      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Daily Coding Practice" });
      habitId = res.body.data.id;
    });

    it("records completed activity with completedAt timestamp", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "completed",
          activityDate: "2026-11-22",
          source: "manual",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("completed");
      expect(res.body.data.activityDate).toBe("2026-11-22");
      expect(res.body.data.completedAt).toBeDefined();
      expect(res.body.data.source).toBe("manual");
    });

    it("records missed activity with null completedAt timestamp", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "missed",
          activityDate: "2026-11-23",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("missed");
      expect(res.body.data.completedAt).toBeNull();
    });

    it("rejects duplicate daily logs for the same habit and activityDate", async () => {
      // First log
      const res1 = await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "completed",
          activityDate: "2026-11-22",
        });
      expect(res1.status).toBe(201);

      // Duplicate log on same date
      const res2 = await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "completed",
          activityDate: "2026-11-22",
        });
      expect(res2.status).toBe(409);
      expect(res2.body.errorCode).toBe("DUPLICATE_ACTIVITY_LOG");
    });

    it("retrieves activity history with date filtering and pagination", async () => {
      // Record 3 logs on different dates
      await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ status: "completed", activityDate: "2026-11-20" });

      await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ status: "completed", activityDate: "2026-11-21" });

      await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ status: "missed", activityDate: "2026-11-22" });

      // Query with date filter
      const res = await request(app)
        .get(`/api/v1/activities/${habitId}/logs?startDate=2026-11-21&endDate=2026-11-22&page=1&limit=10`)
        .set("Authorization", `Bearer ${tokenA1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2);
      expect(res.body.pagination.total).toBe(2);
    });

    it("rejects logging on invalid habit IDs with 404", async () => {
      const nonExistentId = crypto.randomUUID();
      const res = await request(app)
        .post(`/api/v1/activities/${nonExistentId}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          status: "completed",
          activityDate: "2026-11-22",
        });

      expect(res.status).toBe(404);
    });

    it("rejects cross-tenant activity log access", async () => {
      const res = await request(app)
        .post(`/api/v1/activities/${habitId}/logs`)
        .set("Authorization", `Bearer ${tokenB}`) // Tenant B
        .send({
          status: "completed",
          activityDate: "2026-11-22",
        });

      expect(res.status).toBe(404);
    });
  });

  // ==========================================
  // 5. Tenant isolation
  // ==========================================
  describe("5. Tenant Isolation", () => {
    let habitTenantA;

    beforeEach(async () => {
      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ name: "Tenant A Proprietary Habit" });
      habitTenantA = res.body.data.id;

      await request(app)
        .post(`/api/v1/activities/${habitTenantA}/logs`)
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({ status: "completed", activityDate: "2026-11-22" });
    });

    it("ensures Tenant A cannot be accessed by Tenant B", async () => {
      const res = await request(app)
        .get(`/api/v1/activities/${habitTenantA}`)
        .set("Authorization", `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });

    it("ensures Tenant B cannot update Tenant A's records", async () => {
      const res = await request(app)
        .put(`/api/v1/activities/${habitTenantA}`)
        .set("Authorization", `Bearer ${tokenB}`)
        .send({ name: "Overwritten by Tenant B" });
      expect(res.status).toBe(404);
    });

    it("ensures Tenant B cannot retrieve Tenant A's activity logs", async () => {
      const res = await request(app)
        .get(`/api/v1/activities/${habitTenantA}/logs`)
        .set("Authorization", `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });

    it("ensures client-supplied tenantId in body/query cannot override JWT tenant context", async () => {
      const spoofedTenantId = crypto.randomUUID();

      const res = await request(app)
        .post("/api/v1/activities")
        .set("Authorization", `Bearer ${tokenA1}`)
        .send({
          name: "Tenant Spoofing Attempt",
          tenantId: spoofedTenantId,
        });

      expect(res.status).toBe(201);
      // Stored tenantId must match JWT, not the spoofed body
      expect(res.body.data.tenantId).toBe(tenantA);
      expect(res.body.data.tenantId).not.toBe(spoofedTenantId);
    });
  });

  // ==========================================
  // 6. Service Health Check
  // ==========================================
  describe("6. Service Health", () => {
    it("returns 200 OK with database connection status", async () => {
      const res = await request(app).get("/health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("OK");
      expect(res.body.database).toBe("connected");
    });
  });
});

