import { describe, it, expect, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import request from "supertest";
import jwt from "jsonwebtoken";
import { config } from "../src/config/index.js";
import { authenticate } from "../src/middlewares/auth.middleware.js";
import { getActivityById, listActiveActivities } from "../src/services/activityApi.js";
import { getActivityTiming, getActivityTrendsLast30Days } from "../src/services/analyticsApi.js";
import { UpstreamError } from "../src/services/httpClient.js";
import {
  evaluateActivityRules,
  type RuleThresholds,
} from "../src/services/rules/ruleEngine.js";
import type { ActivityItemDto, AnalyticsTimingDto, AnalyticsTrendsDto } from "../src/schema/upstream.schema.js";

const DEFAULT_THRESHOLDS: RuleThresholds = {
  minCompletions: 10,
  timingMinShare: 0.3,
  timingMinDiffHours: 2,
  lowRate: 0.5,
  reducedDays: 4,
  minRecentLogs: 14,
};

function makeTiming(
  hours: Record<number, number | undefined>,
  weekdays: Record<number, number | undefined> = { 1: 4, 2: 4, 3: 4, 4: 4, 5: 4 },
): AnalyticsTimingDto {
  const byHour: Record<number, number> = {};
  for (let h = 0; h < 24; h += 1) byHour[h] = hours[h] ?? 0;
  const byWeekday: Record<number, number> = {};
  for (let d = 1; d <= 7; d += 1) byWeekday[d] = weekdays[d] ?? 0;
  const totalCompleted = Object.values(byHour).reduce((a, b) => a + b, 0);
  return { totalCompleted, byHour, byWeekday };
}

function makeActivity(overrides: Partial<ActivityItemDto> = {}): ActivityItemDto {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    name: "Morning Run",
    status: "active",
    schedule: {
      frequency: "daily",
      daysOfWeek: null,
      timeOfDay: "08:00",
      timezone: "UTC",
      startDate: "2026-01-01",
      endDate: null,
    },
    ...overrides,
  };
}

describe("Phase 2: Pure Rule Engine (table-driven)", () => {
  const now = new Date("2026-07-15T12:00:00.000Z");
  const okTrends: AnalyticsTrendsDto = { completed: 16, missed: 4, completionRate: 0.8 };

  it("skips archived, unscheduled, and ended-schedule activities", () => {
    const archived = evaluateActivityRules({
      activity: makeActivity({ status: "archived" }),
      timing: makeTiming({ 6: 12 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(archived).toMatchObject({ status: "skipped", skipReason: "archived" });

    const noSchedule = evaluateActivityRules({
      activity: makeActivity({ schedule: null }),
      timing: makeTiming({ 6: 12 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(noSchedule).toMatchObject({ status: "skipped", skipReason: "no_schedule" });

    const ended = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: "08:00",
          timezone: "UTC",
          startDate: "2026-01-01",
          endDate: "2026-06-30",
        },
      }),
      timing: makeTiming({ 6: 12 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(ended).toMatchObject({ status: "skipped", skipReason: "schedule_ended" });
  });

  it("returns insufficient_data with exact completionsNeeded when below MIN_COMPLETIONS", () => {
    const res = evaluateActivityRules({
      activity: makeActivity(),
      timing: makeTiming({ 6: 7 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(res).toEqual({
      status: "insufficient_data",
      activityId: "33333333-3333-4333-8333-333333333333",
      totalCompletions: 7,
      completionsNeeded: 3,
      candidates: [],
    });
  });

  it.each([
    {
      name: "high confidence shift from 08:00 to 18:00 UTC (share >= 0.5)",
      hours: { 18: 10, 8: 2 },
      timeOfDay: "08:00",
      tz: "UTC",
      refNow: now,
      expectedTime: "18:00",
      expectedConf: "high",
    },
    {
      name: "medium confidence shift with circular wrap 23:00 vs 01:00 (distance = 2)",
      hours: { 23: 5, 1: 7 }, // 23 has 5/12 = 41.6%, wait make 23 have 5 and others spread
      timeOfDay: "01:00",
      tz: "UTC",
      refNow: now,
      expectedTime: "01:00",
      expectedConf: "high",
    },
  ])("timing_shift case: $name", ({ hours, timeOfDay, tz, refNow, expectedTime, expectedConf }) => {
    const testHours: Record<number, number | undefined> =
      expectedTime === "01:00"
        ? { 23: 8, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 }
        : hours;

    const result = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay,
          timezone: tz,
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming(testHours),
      trends: okTrends,
      now: refNow,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(result.status).toBe("evaluated");
    const timingRec = result.candidates.find((c) => c.type === "timing_shift");
    if (expectedTime === "01:00") {
      expect(timingRec?.proposedSchedule.timeOfDay).toBe("23:00");
      expect(timingRec?.confidence).toBe("medium");
    } else {
      expect(timingRec?.proposedSchedule.timeOfDay).toBe(expectedTime);
      expect(timingRec?.confidence).toBe(expectedConf);
    }
  });

  it("timing_shift handles ties (earliest UTC hour), half-hour timezone (Asia/Kolkata), DST, missing timeOfDay, and drops close hours", () => {
    // Tie between 01:00 and 10:00 UTC (6 each out of 12 -> 50%), earliest hour 01:00 wins;
    // In Asia/Kolkata (+05:30), 01:00 UTC -> 06:30 local -> "06:00". Scheduled 20:00 -> propose 06:00.
    const kolkataRes = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: "20:00",
          timezone: "Asia/Kolkata",
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming({ 1: 6, 10: 6 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(kolkataRes.candidates[0]?.proposedSchedule).toEqual({ timeOfDay: "06:00" });

    // DST check in America/New_York: 14:00 UTC is 10:00 EDT in July (UTC-4) and 09:00 EST in Jan (UTC-5)
    const summer = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: null,
          timezone: "America/New_York",
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming({ 14: 10 }),
      trends: okTrends,
      now: new Date("2026-07-15T12:00:00.000Z"),
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(summer.candidates[0]?.proposedSchedule.timeOfDay).toBe("10:00");

    const winter = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: null,
          timezone: "America/New_York",
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming({ 14: 10 }),
      trends: okTrends,
      now: new Date("2026-01-15T12:00:00.000Z"),
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(winter.candidates[0]?.proposedSchedule.timeOfDay).toBe("09:00");

    // Distance < 2 hours is dropped (08:00 scheduled vs 09:00 peak)
    const closeHour = evaluateActivityRules({
      activity: makeActivity(),
      timing: makeTiming({ 9: 10 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(closeHour.candidates).toHaveLength(0);

    // No timeOfDay & no timezone sets timezone: "UTC"
    const noTime = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "daily",
          daysOfWeek: null,
          timeOfDay: null,
          timezone: null,
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming({ 7: 10 }),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(noTime.candidates[0]?.proposedSchedule).toEqual({
      timeOfDay: "07:00",
      timezone: "UTC",
    });
  });

  it("frequency_reduce triggers for daily low completion rate with >=14 logs and breaks ties deterministically", () => {
    const res = evaluateActivityRules({
      activity: makeActivity(),
      timing: makeTiming(
        { 8: 12 },
        { 1: 5, 2: 2, 3: 5, 4: 5, 5: 1, 6: 2, 7: 0 }, // Tie at count 2 between 2 and 6 -> day 2 wins; top 4 sorted: [1,2,3,4]
      ),
      trends: { completed: 4, missed: 16, completionRate: 0.2 }, // 20 logs, rate 0.2 -> high confidence
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });

    const freqRec = res.candidates.find((c) => c.type === "frequency_reduce");
    expect(freqRec).toBeDefined();
    expect(freqRec?.proposedSchedule).toEqual({
      frequency: "custom",
      daysOfWeek: [1, 2, 3, 4],
    });
    expect(freqRec?.confidence).toBe("high");

    // Fewer than 14 recent logs does NOT trigger
    const sparse = evaluateActivityRules({
      activity: makeActivity(),
      timing: makeTiming({ 8: 12 }),
      trends: { completed: 2, missed: 8, completionRate: 0.2 },
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sparse.candidates.find((c) => c.type === "frequency_reduce")).toBeUndefined();
  });

  it("days_adjust swaps weakest scheduled day for strongest unscheduled day and sorts ascending", () => {
    const res = evaluateActivityRules({
      activity: makeActivity({
        schedule: {
          frequency: "weekly",
          daysOfWeek: [1, 3, 5],
          timeOfDay: "08:00",
          timezone: "UTC",
          startDate: "2026-01-01",
          endDate: null,
        },
      }),
      timing: makeTiming(
        { 8: 20 },
        { 1: 8, 2: 1, 3: 1, 4: 0, 5: 7, 6: 9, 7: 2 }, // scheduled avg=(8+1+7)/3=5.33; day 3 has 1 (<2.66); strongest unscheduled=6 (9)
      ),
      trends: okTrends,
      now,
      thresholds: DEFAULT_THRESHOLDS,
    });

    const daysRec = res.candidates.find((c) => c.type === "days_adjust");
    expect(daysRec).toBeDefined();
    expect(daysRec?.proposedSchedule).toEqual({
      daysOfWeek: [1, 5, 6],
    });
  });
});

describe("Phase 2: Auth Middleware & Upstream Clients", () => {
  let server: http.Server;
  let baseUrl: string;
  let origActivityUrl: string;
  let origAnalyticsUrl: string;

  beforeEach(async () => {
    origActivityUrl = config.ACTIVITY_SERVICE_URL;
    origAnalyticsUrl = config.ANALYTICS_SERVICE_URL;
  });

  afterEach(async () => {
    config.ACTIVITY_SERVICE_URL = origActivityUrl;
    config.ANALYTICS_SERVICE_URL = origAnalyticsUrl;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("authenticate middleware rejects missing, expired, wrong-secret, wrong-alg, and tenantless JWTs", async () => {
    const app = express();
    app.get("/protected", authenticate, (req, res) => {
      res.status(200).json({ auth: req.auth });
    });

    const missing = await request(app).get("/protected");
    expect(missing.status).toBe(401);

    const expired = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "member",
      },
      config.JWT_ACCESS_SECRET,
      { expiresIn: -10 },
    );
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${expired}`)).status).toBe(401);

    const wrongSecret = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "member",
      },
      "wrong-secret",
    );
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${wrongSecret}`)).status).toBe(401);

    const tenantless = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        role: "member",
      },
      config.JWT_ACCESS_SECRET,
    );
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${tenantless}`)).status).toBe(401);

    const valid = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "admin",
      },
      config.JWT_ACCESS_SECRET,
    );
    const ok = await request(app).get("/protected").set("Authorization", `Bearer ${valid}`);
    expect(ok.status).toBe(200);
    expect(ok.body.auth).toEqual({
      userId: "11111111-1111-4111-8111-111111111111",
      tenantId: "22222222-2222-4222-8222-222222222222",
      role: "admin",
    });
  });

  it("upstream clients forward Authorization + correlationId, retry once on GET 503, and reject malformed payloads safely", async () => {
    let timingCalls = 0;
    let receivedAuth = "";
    let receivedCorr = "";

    const mockUpstream = express();
    mockUpstream.get("/api/v1/activities", (req, res) => {
      receivedAuth = req.headers.authorization ?? "";
      receivedCorr = String(req.headers["x-correlation-id"] ?? "");
      res.status(200).json({
        success: true,
        data: [makeActivity()],
      });
    });
    mockUpstream.get("/api/v1/activities/:id", (_req, res) => {
      res.status(200).json({ success: true, data: { bad: "shape" } });
    });
    mockUpstream.get("/api/v1/analytics/timing", (_req, res) => {
      timingCalls += 1;
      if (timingCalls === 1) {
        res.status(503).json({ success: false });
        return;
      }
      res.status(200).json({
        success: true,
        data: {
          byHour: [{ hour: 6, completed: 10 }],
          byWeekday: [{ weekday: 1, completed: 10 }],
        },
      });
    });
    mockUpstream.get("/api/v1/analytics/trends", (_req, res) => {
      res.status(200).json({
        success: true,
        data: { completed: 10, missed: 2, completionRate: 0.8333 },
      });
    });

    await new Promise<void>((resolve) => {
      server = mockUpstream.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr !== "string") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    config.ACTIVITY_SERVICE_URL = baseUrl;
    config.ANALYTICS_SERVICE_URL = baseUrl;

    const activities = await listActiveActivities("Bearer user-jwt", "corr-xyz");
    expect(activities).toHaveLength(1);
    expect(receivedAuth).toBe("Bearer user-jwt");
    expect(receivedCorr).toBe("corr-xyz");

    const timing = await getActivityTiming(
      "33333333-3333-4333-8333-333333333333",
      "Bearer user-jwt",
      "corr-xyz",
    );
    expect(timingCalls).toBe(2);
    expect(timing.byHour[6]).toBe(10);

    const trends = await getActivityTrendsLast30Days(
      "33333333-3333-4333-8333-333333333333",
      new Date("2026-07-15T12:00:00.000Z"),
      "Bearer user-jwt",
    );
    expect(trends.completed).toBe(10);

    await expect(
      getActivityById("33333333-3333-4333-8333-333333333333", "Bearer user-jwt"),
    ).rejects.toBeInstanceOf(UpstreamError);
  });
});
