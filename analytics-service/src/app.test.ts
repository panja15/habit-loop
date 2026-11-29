import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app } from "./app.js";
import { config } from "./config/index.js";
import { analyticsRepository } from "./repositories/analytics.repository.js";

describe("Analytics Service API & Repositories", () => {
  const tenantId = "test-tenant-123";
  const userId = "test-user-456";

  const token = jwt.sign(
    {
      sub: userId,
      tenantId,
      role: "member",
    },
    config.JWT_ACCESS_SECRET
  );

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("should return health status UP", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("UP");
    expect(res.body.service).toBe("analytics-service");
  });

  it("should return 401 when token is missing", async () => {
    const res = await request(app).get(`/api/v1/analytics/users/${userId}/summary`);
    expect(res.status).toBe(401);
  });

  it("should return 403 when member attempts to access another user's summary", async () => {
    const res = await request(app)
      .get(`/api/v1/analytics/users/different-user-789/summary`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("should return user summary successfully for authenticated user", async () => {
    vi.spyOn(analyticsRepository, "getUserSummary").mockResolvedValueOnce({
      totalCompleted: 15,
      totalMissed: 2,
      completionRate: 88,
      activeStreaks: 2,
    });

    const res = await request(app)
      .get(`/api/v1/analytics/users/${userId}/summary`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.completionRate).toBe(88);
    expect(res.body.data.totalCompleted).toBe(15);
  });

  it("should return user streaks successfully", async () => {
    vi.spyOn(analyticsRepository, "getUserStreaks").mockResolvedValueOnce([
      {
        activityId: "act-1",
        currentStreak: 5,
        longestStreak: 10,
        lastLoggedDate: "2026-11-26",
        totalCompleted: 12,
        totalMissed: 1,
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/analytics/users/${userId}/streaks`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].currentStreak).toBe(5);
  });

  it("should return user trends successfully", async () => {
    vi.spyOn(analyticsRepository, "getUserTrends").mockResolvedValueOnce([
      {
        date: "2026-11-26",
        activityId: "act-1",
        completedCount: 1,
        missedCount: 0,
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/analytics/users/${userId}/trends`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0].completedCount).toBe(1);
  });

  it("should return challenge leaderboard successfully", async () => {
    const challengeId = "challenge-abc";
    vi.spyOn(analyticsRepository, "getChallengeLeaderboard").mockResolvedValueOnce([
      {
        userId,
        completedDays: 7,
        joinedAt: "2026-11-01T00:00:00Z",
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/analytics/challenges/${challengeId}/leaderboard`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0].completedDays).toBe(7);
  });

  it("should return caller summary, trends, streaks, and timing", async () => {
    vi.spyOn(analyticsRepository, "getUserSummary").mockResolvedValueOnce({
      totalCompleted: 10,
      totalMissed: 2,
      completionRate: 83,
      activeStreaks: 1,
      activeDays: 5,
    });
    vi.spyOn(analyticsRepository, "getUserTrends").mockResolvedValueOnce([
      { date: "2026-11-24", activityId: "all", completedCount: 4, missedCount: 1 },
    ]);
    vi.spyOn(analyticsRepository, "getUserStreaks").mockResolvedValueOnce([
      {
        activityId: "11111111-1111-4111-8111-111111111111",
        currentStreak: 3,
        longestStreak: 5,
        lastLoggedDate: "2026-11-26",
        totalCompleted: 10,
        totalMissed: 2,
      },
    ]);
    vi.spyOn(analyticsRepository, "getUserTiming").mockResolvedValueOnce({
      activityId: "11111111-1111-4111-8111-111111111111",
      totalCompleted: 10,
      byHour: { "8": 6, "9": 4 },
      byWeekday: { "1": 5, "3": 5 },
      topHours: [{ hour: 8, completed: 6 }],
      topWeekdays: [{ weekday: 1, completed: 5 }],
    });

    const summaryRes = await request(app)
      .get("/api/v1/analytics/summary?from=2026-11-01&to=2026-11-28")
      .set("Authorization", `Bearer ${token}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.headers["cache-control"]).toBe("no-store");
    expect(summaryRes.body.data.totalCompleted).toBe(10);

    const trendsRes = await request(app)
      .get("/api/v1/analytics/trends?from=2026-11-01&to=2026-11-28&granularity=week")
      .set("Authorization", `Bearer ${token}`);
    expect(trendsRes.status).toBe(200);
    expect(trendsRes.body.data).toHaveLength(1);

    const streaksRes = await request(app)
      .get("/api/v1/analytics/streaks?activityId=11111111-1111-4111-8111-111111111111")
      .set("Authorization", `Bearer ${token}`);
    expect(streaksRes.status).toBe(200);
    expect(streaksRes.body.data[0].currentStreak).toBe(3);

    const timingRes = await request(app)
      .get("/api/v1/analytics/timing?activityId=11111111-1111-4111-8111-111111111111")
      .set("Authorization", `Bearer ${token}`);
    expect(timingRes.status).toBe(200);
    expect(timingRes.body.data.byHour["8"]).toBe(6);
  });

  it("should return 400 on invalid date range or unknown query parameter", async () => {
    const reversed = await request(app)
      .get("/api/v1/analytics/trends?from=2026-11-28&to=2026-11-01")
      .set("Authorization", `Bearer ${token}`);
    expect(reversed.status).toBe(400);

    const unknown = await request(app)
      .get("/api/v1/analytics/timing?bogus=1")
      .set("Authorization", `Bearer ${token}`);
    expect(unknown.status).toBe(400);
  });

  it("should enforce admin role on /tenant/summary", async () => {
    const memberRes = await request(app)
      .get("/api/v1/analytics/tenant/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(memberRes.status).toBe(403);

    const adminToken = jwt.sign(
      { sub: userId, tenantId, role: "admin" },
      config.JWT_ACCESS_SECRET
    );
    vi.spyOn(analyticsRepository, "getTenantSummary").mockResolvedValueOnce({
      totalCompleted: 25,
      totalMissed: 5,
      completionRate: 83,
      activeDays: 7,
      trends: [{ date: "2026-11-26", completedCount: 5, missedCount: 1 }],
    });

    const adminRes = await request(app)
      .get("/api/v1/analytics/tenant/summary?from=2026-11-01&to=2026-11-28")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.totalCompleted).toBe(25);
  });
});
