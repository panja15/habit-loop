import { Router } from "express";
import { AnalyticsController } from "../controllers/analytics.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// All analytics endpoints require authentication & tenant context
router.use(authenticate);

router.get("/summary", AnalyticsController.getSummary);
router.get("/trends", AnalyticsController.getTrends);
router.get("/streaks", AnalyticsController.getStreaks);
router.get("/timing", AnalyticsController.getTiming);
router.get("/tenant/summary", AnalyticsController.getTenantSummary);

router.get("/users/:userId/summary", AnalyticsController.getUserSummary);
router.get("/users/:userId/streaks", AnalyticsController.getUserStreaks);
router.get("/users/:userId/trends", AnalyticsController.getUserTrends);
router.get("/challenges/:challengeId/leaderboard", AnalyticsController.getChallengeLeaderboard);

export default router;
