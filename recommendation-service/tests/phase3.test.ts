import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from "vitest";
import express from "express";
import http from "node:http";
import request from "supertest";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { config } from "../src/config/index.js";
import {
  sequelize,
  syncDB,
  Recommendation,
  RecommendationState,
  ProcessedEvent,
} from "../src/models/index.js";
import { app } from "../src/app.js";
import { logger } from "../src/utils/logger.js";
import { Writable } from "node:stream";
import winston from "winston";

function signToken(
  userId: string,
  tenantId: string,
  role: "admin" | "member" = "member",
): string {
  return jwt.sign({ sub: userId, tenantId, role }, config.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m",
  });
}

describe("Phase 3: Refresh, List/Get, Dismiss, Apply & Isolation (PostgreSQL + Mocked Upstreams)", () => {
  const tenantA = "11111111-1111-4111-8111-111111111111";
  const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const userA = "22222222-2222-4222-8222-222222222222";
  const userB = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const activity1 = "33333333-3333-4333-8333-333333333333";
  const activity2 = "44444444-4444-4444-8444-444444444444";

  let mockServer: http.Server;
  let mockBaseUrl: string;
  let origActivityUrl: string;
  let origAnalyticsUrl: string;
  let origCooldown: number;

  // Dynamic mock controls
  let mockActivities: Array<{
    id: string;
    tenantId: string;
    userId: string;
    name: string;
    status: "active" | "archived";
    schedule: {
      frequency: "daily" | "weekly" | "custom";
      daysOfWeek: number[] | null;
      timeOfDay: string | null;
      timezone: string | null;
      startDate: string;
      endDate: string | null;
    } | null;
  }> = [];
  let mockTimingByActivity: Record<string, unknown> = {};
  let mockTrendsByActivity: Record<string, unknown> = {};
  let mockUpstreamDown = false;
  let mockPutBehavior: "ok" | "400" | "500" = "ok";
  let putCalls: Array<{ activityId: string; body: unknown; auth: string }> = [];
  let observedAuthHeaders: string[] = [];

  beforeAll(async () => {
    origActivityUrl = config.ACTIVITY_SERVICE_URL;
    origAnalyticsUrl = config.ANALYTICS_SERVICE_URL;
    origCooldown = config.REFRESH_COOLDOWN_SECONDS;

    await sequelize.authenticate();
    await syncDB({ force: true });

    const mockApp = express();
    mockApp.use(express.json());
    mockApp.use((req, _res, next) => {
      if (req.headers.authorization) {
        observedAuthHeaders.push(req.headers.authorization);
      }
      next();
    });

    mockApp.get("/api/v1/activities", (_req, res) => {
      if (mockUpstreamDown) {
        res.status(503).json({ success: false });
        return;
      }
      res.status(200).json({ success: true, data: mockActivities });
    });

    mockApp.get("/api/v1/activities/:id", (req, res) => {
      if (mockUpstreamDown) {
        res.status(503).json({ success: false });
        return;
      }
      const found = mockActivities.find((a) => a.id === req.params["id"]);
      if (!found) {
        res.status(404).json({ success: false });
        return;
      }
      res.status(200).json({ success: true, data: found });
    });

    mockApp.put("/api/v1/activities/:id/schedule", (req, res) => {
      putCalls.push({
        activityId: String(req.params["id"]),
        body: req.body,
        auth: req.headers.authorization ?? "",
      });
      if (mockPutBehavior === "400") {
        res.status(400).json({ success: false, message: "Invalid schedule" });
        return;
      }
      if (mockPutBehavior === "500") {
        res.status(500).json({ success: false, message: "Internal error" });
        return;
      }
      res.status(200).json({ success: true, data: req.body });
    });

    mockApp.get("/api/v1/analytics/timing", (req, res) => {
      if (mockUpstreamDown) {
        res.status(503).json({ success: false });
        return;
      }
      const actId = String(req.query["activityId"] ?? "");
      const timing = mockTimingByActivity[actId];
      if (!timing) {
        res.status(503).json({ success: false });
        return;
      }
      res.status(200).json({ success: true, data: timing });
    });

    mockApp.get("/api/v1/analytics/trends", (req, res) => {
      if (mockUpstreamDown) {
        res.status(503).json({ success: false });
        return;
      }
      const actId = String(req.query["activityId"] ?? "");
      const trends = mockTrendsByActivity[actId];
      if (!trends) {
        res.status(503).json({ success: false });
        return;
      }
      res.status(200).json({ success: true, data: trends });
    });

    await new Promise<void>((resolve) => {
      mockServer = mockApp.listen(0, "127.0.0.1", () => {
        const addr = mockServer.address();
        if (addr && typeof addr !== "string") {
          mockBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    config.ACTIVITY_SERVICE_URL = mockBaseUrl;
    config.ANALYTICS_SERVICE_URL = mockBaseUrl;
  });

  afterAll(async () => {
    config.ACTIVITY_SERVICE_URL = origActivityUrl;
    config.ANALYTICS_SERVICE_URL = origAnalyticsUrl;
    config.REFRESH_COOLDOWN_SECONDS = origCooldown;
    if (mockServer) {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    }
    await sequelize.close();
  });

  beforeEach(async () => {
    await Recommendation.destroy({ where: {}, truncate: true });
    await RecommendationState.destroy({ where: {}, truncate: true });
    await ProcessedEvent.destroy({ where: {}, truncate: true });

    config.REFRESH_COOLDOWN_SECONDS = 0; // default off unless specifically testing cooldown
    mockUpstreamDown = false;
    mockPutBehavior = "ok";
    putCalls = [];
    observedAuthHeaders = [];

    mockActivities = [
      {
        id: activity1,
        tenantId: tenantA,
        userId: userA,
        name: "Morning Run",
        status: "active",
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: "08:00",
          timezone: "UTC",
          startDate: "2026-01-01",
          endDate: "2027-12-31",
        },
      },
    ];

    mockTimingByActivity = {
      [activity1]: {
        byHour: [{ hour: 18, completed: 12 }],
        byWeekday: [
          { weekday: 1, completed: 3 },
          { weekday: 2, completed: 3 },
          { weekday: 3, completed: 3 },
          { weekday: 4, completed: 3 },
        ],
      },
    };
    mockTrendsByActivity = {
      [activity1]: { completed: 16, missed: 2, completionRate: 0.888 },
    };
  });

  it("refresh creates recommendation, avoids churn on identical hash, supersedes on change or resolved rule, and respects cooldown", async () => {
    const token = signToken(userA, tenantA);

    // 1. Initial GET shows stale=true and empty data without creating rows
    const initialGet = await request(app)
      .get("/api/v1/recommendations")
      .set("Authorization", `Bearer ${token}`);
    expect(initialGet.status).toBe(200);
    expect(initialGet.body.data).toHaveLength(0);
    expect(initialGet.body.meta.stale).toBe(true);
    expect(await Recommendation.count()).toBe(0);

    // 2. Refresh generates timing_shift (18:00)
    const r1 = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(r1.status).toBe(200);
    expect(r1.body.data).toHaveLength(1);
    const firstId = r1.body.data[0].id as string;
    expect(r1.body.data[0].type).toBe("timing_shift");
    expect(r1.body.data[0].proposedSchedule).toEqual({ timeOfDay: "18:00" });

    // 3. Second refresh with identical data keeps the exact same row (no churn)
    const r2 = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(r2.status).toBe(200);
    expect(r2.body.data).toHaveLength(1);
    expect(r2.body.data[0].id).toBe(firstId);

    // 4. Peak hour changes to 20:00 -> old row superseded, new pending row inserted
    mockTimingByActivity[activity1] = {
      byHour: [{ hour: 20, completed: 14 }],
      byWeekday: [{ weekday: 1, completed: 14 }],
    };
    const r3 = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(r3.status).toBe(200);
    expect(r3.body.data).toHaveLength(1);
    expect(r3.body.data[0].id).not.toBe(firstId);
    const oldRow = await Recommendation.findByPk(firstId);
    expect(oldRow?.status).toBe("superseded");

    // 5. Rule no longer applies (peak aligns with scheduled 08:00) -> old pending superseded
    mockTimingByActivity[activity1] = {
      byHour: [{ hour: 8, completed: 15 }],
      byWeekday: [{ weekday: 1, completed: 15 }],
    };
    const r4 = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(r4.status).toBe(200);
    expect(r4.body.data).toHaveLength(0);

    // 6. Cooldown returns cached data with meta.cooldown = true
    config.REFRESH_COOLDOWN_SECONDS = 60;
    const rCooldown = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(rCooldown.status).toBe(200);
    expect(rCooldown.body.meta.cooldown).toBe(true);
  });

  it("refresh handles partial errors, 503 when all upstreams fail, and concurrent refresh safety", async () => {
    const token = signToken(userA, tenantA);

    // Two activities: activity2 missing from timing mock -> fails while activity1 succeeds
    mockActivities.push({
      id: activity2,
      tenantId: tenantA,
      userId: userA,
      name: "Reading",
      status: "active",
      schedule: {
        frequency: "daily",
        daysOfWeek: null,
        timeOfDay: "09:00",
        timezone: "UTC",
        startDate: "2026-01-01",
        endDate: null,
      },
    });

    const partial = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(partial.status).toBe(200);
    expect(partial.body.data).toHaveLength(1);
    expect(partial.body.meta.errors).toHaveLength(1);
    expect(partial.body.meta.errors[0].activityId).toBe(activity2);

    // Concurrent refreshes on clean slate produce at most 1 pending row (partial unique index)
    await Recommendation.destroy({ where: {}, truncate: true });
    await RecommendationState.destroy({ where: {}, truncate: true });
    mockActivities = mockActivities.slice(0, 1);
    const [c1, c2] = await Promise.all([
      request(app)
        .post("/api/v1/recommendations/refresh")
        .set("Authorization", `Bearer ${token}`)
        .send({}),
      request(app)
        .post("/api/v1/recommendations/refresh")
        .set("Authorization", `Bearer ${token}`)
        .send({}),
    ]);
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    const pendingCount = await Recommendation.count({
      where: { status: "pending", activityId: activity1 },
    });
    expect(pendingCount).toBe(1);

    // All upstreams down -> 503
    mockUpstreamDown = true;
    const downRes = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(downRes.status).toBe(503);
  });

  it("apply updates schedule preserving startDate/endDate, handles idempotency, concurrency, outdated schedules, 422, 503, and stale locks", async () => {
    const token = signToken(userA, tenantA);
    const gen = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    const recId = gen.body.data[0].id as string;

    // 1. 400 from Activity -> 422 and stays pending
    mockPutBehavior = "400";
    const res422 = await request(app)
      .post(`/api/v1/recommendations/${recId}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(res422.status).toBe(422);
    expect((await Recommendation.findByPk(recId))?.status).toBe("pending");

    // 2. 500 from Activity -> 503 and stays pending
    mockPutBehavior = "500";
    const res503 = await request(app)
      .post(`/api/v1/recommendations/${recId}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(res503.status).toBe(503);
    expect((await Recommendation.findByPk(recId))?.status).toBe("pending");

    // 3. Concurrent applies -> only ONE PUT executed
    mockPutBehavior = "ok";
    putCalls = [];
    const [a1, a2] = await Promise.all([
      request(app)
        .post(`/api/v1/recommendations/${recId}/apply`)
        .set("Authorization", `Bearer ${token}`),
      request(app)
        .post(`/api/v1/recommendations/${recId}/apply`)
        .set("Authorization", `Bearer ${token}`),
    ]);
    const statuses = [a1.status, a2.status].sort();
    expect(statuses[0]).toBe(200);
    expect(putCalls).toHaveLength(1);
    expect(putCalls[0]?.body).toEqual({
      frequency: "daily",
      daysOfWeek: null,
      timeOfDay: "18:00",
      timezone: "UTC",
      startDate: "2026-01-01",
      endDate: "2027-12-31",
    });

    // 4. Repeated apply is idempotent (200, no extra PUT)
    const again = await request(app)
      .post(`/api/v1/recommendations/${recId}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(again.status).toBe(200);
    expect(putCalls).toHaveLength(1);

    // 5. Outdated schedule returns 409 RECOMMENDATION_OUTDATED and marks superseded
    await Recommendation.destroy({ where: {}, truncate: true });
    await RecommendationState.destroy({ where: {}, truncate: true });
    const gen2 = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    const rec2Id = gen2.body.data[0].id as string;
    if (mockActivities[0]?.schedule) {
      mockActivities[0].schedule.timeOfDay = "11:00";
    }
    const outdated = await request(app)
      .post(`/api/v1/recommendations/${rec2Id}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(outdated.status).toBe(409);
    expect(outdated.body.errorCode).toBe("RECOMMENDATION_OUTDATED");
    expect((await Recommendation.findByPk(rec2Id))?.status).toBe("superseded");

    // 6. Stale applying lock can be reclaimed
    if (mockActivities[0]?.schedule) {
      mockActivities[0].schedule.timeOfDay = "08:00";
    }
    const baseSchedule = mockActivities[0]?.schedule;
    if (!baseSchedule) {
      throw new Error("Expected mock schedule to be defined");
    }
    const staleLockRec = await Recommendation.create({
      id: uuidv4(),
      tenantId: tenantA,
      userId: userA,
      activityId: activity1,
      type: "timing_shift",
      status: "applying",
      title: "Shift to 18:00",
      reason: "Test",
      confidence: "high",
      evidence: {},
      proposedSchedule: { timeOfDay: "18:00" },
      scheduleSnapshot: baseSchedule,
      contentHash: "abc123",
      generatedAt: new Date(Date.now() - 120_000),
      expiresAt: new Date(Date.now() + 86400_000),
      applyingAt: new Date(Date.now() - 120_000), // older than APPLY_LOCK_SECONDS=30
    });
    const reclaimed = await request(app)
      .post(`/api/v1/recommendations/${staleLockRec.id}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(reclaimed.status).toBe(200);
    expect((await Recommendation.findByPk(staleLockRec.id))?.status).toBe("applied");

    // 7. Expired recommendation cannot be applied (409)
    const expiredRec = await Recommendation.create({
      id: uuidv4(),
      tenantId: tenantA,
      userId: userA,
      activityId: activity1,
      type: "timing_shift",
      status: "pending",
      title: "Shift",
      reason: "Expired",
      confidence: "low",
      evidence: {},
      proposedSchedule: { timeOfDay: "19:00" },
      scheduleSnapshot: baseSchedule,
      contentHash: "expired-hash",
      generatedAt: new Date(Date.now() - 20 * 86400_000),
      expiresAt: new Date(Date.now() - 1000),
    });
    const expiredApply = await request(app)
      .post(`/api/v1/recommendations/${expiredRec.id}/apply`)
      .set("Authorization", `Bearer ${token}`);
    expect(expiredApply.status).toBe(409);

    // Excluded from default pending listing, GET does not mutate status
    const listDefault = await request(app)
      .get("/api/v1/recommendations")
      .set("Authorization", `Bearer ${token}`);
    expect(
      listDefault.body.data.find((x: { id: string }) => x.id === expiredRec.id),
    ).toBeUndefined();
  });

  it("dismiss is idempotent, suppresses identical contentHash on refresh, and enforces strict tenant+user isolation", async () => {
    const tokenUserA = signToken(userA, tenantA, "member");
    const tokenAdminTenantA = signToken(userB, tenantA, "admin");
    const tokenSameUserTenantB = signToken(userA, tenantB, "member");

    const gen = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({});
    const recId = gen.body.data[0].id as string;

    // Cross-user in same tenant (even ADMIN!) gets 404 and empty list
    expect(
      (
        await request(app)
          .get(`/api/v1/recommendations/${recId}`)
          .set("Authorization", `Bearer ${tokenAdminTenantA}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/recommendations/${recId}/apply`)
          .set("Authorization", `Bearer ${tokenAdminTenantA}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/recommendations/${recId}/dismiss`)
          .set("Authorization", `Bearer ${tokenAdminTenantA}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get("/api/v1/recommendations")
          .set("Authorization", `Bearer ${tokenAdminTenantA}`)
      ).body.data,
    ).toHaveLength(0);

    // Same userId in Tenant B gets 404 and empty list
    expect(
      (
        await request(app)
          .get(`/api/v1/recommendations/${recId}`)
          .set("Authorization", `Bearer ${tokenSameUserTenantB}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get("/api/v1/recommendations")
          .set("Authorization", `Bearer ${tokenSameUserTenantB}`)
      ).body.data,
    ).toHaveLength(0);

    // Dismiss & idempotent repeat
    const d1 = await request(app)
      .post(`/api/v1/recommendations/${recId}/dismiss`)
      .set("Authorization", `Bearer ${tokenUserA}`);
    expect(d1.status).toBe(200);
    expect(d1.body.data.status).toBe("dismissed");

    const d2 = await request(app)
      .post(`/api/v1/recommendations/${recId}/dismiss`)
      .set("Authorization", `Bearer ${tokenUserA}`);
    expect(d2.status).toBe(200);
    expect(d2.body.data.status).toBe("dismissed");

    // Subsequent refresh with identical suggestion does not recreate it
    const afterDismiss = await request(app)
      .post("/api/v1/recommendations/refresh")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({});
    expect(afterDismiss.body.data).toHaveLength(0);
  });

  it("never logs caller JWT token and validates pagination limits", async () => {
    const token = signToken(userA, tenantA);
    const capturedLogs: string[] = [];
    const memoryStream = new Writable({
      write(chunk, _encoding, callback) {
        capturedLogs.push(chunk.toString());
        callback();
      },
    });
    const streamTransport = new winston.transports.Stream({ stream: memoryStream });
    logger.add(streamTransport);

    try {
      await request(app)
        .post("/api/v1/recommendations/refresh")
        .set("Authorization", `Bearer ${token}`)
        .send({});

      expect(observedAuthHeaders.every((h) => h === `Bearer ${token}`)).toBe(true);
      const joinedLogs = capturedLogs.join("\n");
      expect(joinedLogs).not.toContain(token);

      const badLimit = await request(app)
        .get("/api/v1/recommendations?limit=101")
        .set("Authorization", `Bearer ${token}`);
      expect(badLimit.status).toBe(400);
    } finally {
      logger.remove(streamTransport);
    }
  });
});
