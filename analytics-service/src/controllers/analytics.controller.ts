import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { analyticsRepository } from "../repositories/analytics.repository.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(val: string): boolean {
  if (!isoDateRegex.test(val)) return false;
  const d = new Date(`${val}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
}

function defaultDateRange(): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

function parseDateRangeQuery(
  query: Record<string, unknown>,
  allowedKeys: string[]
): { from: string; to: string } {
  for (const key of Object.keys(query)) {
    if (!allowedKeys.includes(key)) {
      throw ApiError.badRequest(`Unknown query parameter: ${key}`);
    }
  }
  const defaults = defaultDateRange();
  const from = typeof query.from === "string" ? query.from : defaults.from;
  const to = typeof query.to === "string" ? query.to : defaults.to;

  if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
    throw ApiError.badRequest("Invalid date format; expected YYYY-MM-DD");
  }
  const fromMs = Date.parse(`${from}T00:00:00.000Z`);
  const toMs = Date.parse(`${to}T00:00:00.000Z`);
  if (fromMs > toMs) {
    throw ApiError.badRequest("'from' date must not be after 'to' date");
  }
  const diffDays = Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
  if (diffDays > 366) {
    throw ApiError.badRequest("Date range must not exceed 366 days");
  }
  return { from, to };
}

const uuidSchema = z.string().uuid();

export class AnalyticsController {
  // GET /api/v1/analytics/users/:userId/summary
  static async getUserSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.params.userId as string;
      const tenantId = req.user!.tenantId;

      // Access control: regular member can only access own data
      if (req.user!.role !== "admin" && req.user!.sub !== userId) {
        throw ApiError.forbidden("Access denied: You can only view your own analytics summary");
      }

      const summary = await analyticsRepository.getUserSummary(tenantId, userId);
      ApiResponse.success(res, summary, "User analytics summary retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/users/:userId/streaks
  static async getUserStreaks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.params.userId as string;
      const tenantId = req.user!.tenantId;

      if (req.user!.role !== "admin" && req.user!.sub !== userId) {
        throw ApiError.forbidden("Access denied: You can only view your own streaks");
      }

      const streaks = await analyticsRepository.getUserStreaks(tenantId, userId);
      ApiResponse.success(res, streaks, "User streaks retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/users/:userId/trends
  static async getUserTrends(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.params.userId as string;
      const tenantId = req.user!.tenantId;

      if (req.user!.role !== "admin" && req.user!.sub !== userId) {
        throw ApiError.forbidden("Access denied: You can only view your own trends");
      }

      const trends = await analyticsRepository.getUserTrends(tenantId, userId);
      ApiResponse.success(res, trends, "User trends retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/summary?from&to
  static async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { from, to } = parseDateRangeQuery(req.query as Record<string, unknown>, ["from", "to"]);
      const summary = await analyticsRepository.getUserSummary(
        req.user!.tenantId,
        req.user!.sub,
        from,
        to
      );
      res.setHeader("Cache-Control", "no-store");
      ApiResponse.success(res, summary, "User analytics summary retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/trends?from&to&granularity=day|week&activityId
  static async getTrends(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { from, to } = parseDateRangeQuery(req.query as Record<string, unknown>, [
        "from",
        "to",
        "granularity",
        "activityId",
      ]);
      const granularityRaw = req.query.granularity;
      const granularity = granularityRaw === undefined ? "day" : granularityRaw;
      if (granularity !== "day" && granularity !== "week") {
        throw ApiError.badRequest("granularity must be 'day' or 'week'");
      }
      let activityId: string | undefined;
      if (req.query.activityId !== undefined) {
        const parsed = uuidSchema.safeParse(req.query.activityId);
        if (!parsed.success) {
          throw ApiError.badRequest("activityId must be a valid UUID");
        }
        activityId = parsed.data;
      }
      const trends = await analyticsRepository.getUserTrends(
        req.user!.tenantId,
        req.user!.sub,
        { from, to, granularity, activityId }
      );
      res.setHeader("Cache-Control", "no-store");
      ApiResponse.success(res, trends, "User trends retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/streaks?activityId
  static async getStreaks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      for (const key of Object.keys(req.query)) {
        if (key !== "activityId") {
          throw ApiError.badRequest(`Unknown query parameter: ${key}`);
        }
      }
      let activityId: string | undefined;
      if (req.query.activityId !== undefined) {
        const parsed = uuidSchema.safeParse(req.query.activityId);
        if (!parsed.success) {
          throw ApiError.badRequest("activityId must be a valid UUID");
        }
        activityId = parsed.data;
      }
      const streaks = await analyticsRepository.getUserStreaks(
        req.user!.tenantId,
        req.user!.sub,
        activityId
      );
      res.setHeader("Cache-Control", "no-store");
      ApiResponse.success(res, streaks, "User streaks retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/timing?activityId
  static async getTiming(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      for (const key of Object.keys(req.query)) {
        if (key !== "activityId") {
          throw ApiError.badRequest(`Unknown query parameter: ${key}`);
        }
      }
      let activityId: string | undefined;
      if (req.query.activityId !== undefined) {
        const parsed = uuidSchema.safeParse(req.query.activityId);
        if (!parsed.success) {
          throw ApiError.badRequest("activityId must be a valid UUID");
        }
        activityId = parsed.data;
      }
      const timing = await analyticsRepository.getUserTiming(
        req.user!.tenantId,
        req.user!.sub,
        activityId
      );
      res.setHeader("Cache-Control", "no-store");
      ApiResponse.success(res, timing, "User timing breakdown retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/tenant/summary?from&to
  static async getTenantSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user!.role !== "admin") {
        throw ApiError.forbidden("Access denied: Admin role required for tenant summary");
      }
      const { from, to } = parseDateRangeQuery(req.query as Record<string, unknown>, ["from", "to"]);
      const summary = await analyticsRepository.getTenantSummary(req.user!.tenantId, from, to);
      res.setHeader("Cache-Control", "no-store");
      ApiResponse.success(res, summary, "Tenant analytics summary retrieved");
    } catch (error) {
      next(error);
    }
  }

  // GET /api/v1/analytics/challenges/:challengeId/leaderboard
  static async getChallengeLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const challengeId = req.params.challengeId as string;
      const tenantId = req.user!.tenantId;

      const leaderboard = await analyticsRepository.getChallengeLeaderboard(tenantId, challengeId);
      ApiResponse.success(res, leaderboard, "Challenge leaderboard retrieved");
    } catch (error) {
      next(error);
    }
  }
}
