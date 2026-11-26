import { Request, Response, NextFunction } from "express";
import { analyticsRepository } from "../repositories/analytics.repository.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";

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
