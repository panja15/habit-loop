import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  listRecommendationsQuerySchema,
  recommendationIdParamSchema,
  refreshRecommendationsBodySchema,
} from "../schema/recommendation.schema.js";
import {
  applyRecommendationController,
  dismissRecommendationController,
  getRecommendationByIdController,
  listRecommendationsController,
  refreshRecommendationsController,
} from "../controllers/recommendation.controller.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  validate(listRecommendationsQuerySchema, "query"),
  listRecommendationsController,
);

router.post(
  "/refresh",
  validate(refreshRecommendationsBodySchema, "body"),
  refreshRecommendationsController,
);

router.get(
  "/:id",
  validate(recommendationIdParamSchema, "params"),
  getRecommendationByIdController,
);

router.post(
  "/:id/apply",
  validate(recommendationIdParamSchema, "params"),
  applyRecommendationController,
);

router.post(
  "/:id/dismiss",
  validate(recommendationIdParamSchema, "params"),
  dismissRecommendationController,
);

export default router;
