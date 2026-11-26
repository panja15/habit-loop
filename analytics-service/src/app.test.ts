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
});
