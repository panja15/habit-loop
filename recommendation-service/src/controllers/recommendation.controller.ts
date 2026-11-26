import type { Request, Response, NextFunction } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import type {
  ListRecommendationsQuery,
  RefreshRecommendationsBody,
} from "../schema/recommendation.schema.js";
import { applyService } from "../services/apply.service.js";
import { recommendationService } from "../services/recommendation.service.js";

export const listRecommendationsController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { tenantId, userId } = requireAuth(req);
    const query = req.query as unknown as ListRecommendationsQuery;

    const result = await recommendationService.list(tenantId, userId, query);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const getRecommendationByIdController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { tenantId, userId } = requireAuth(req);
    const id = String(req.params["id"] ?? "");

    const recommendation = await recommendationService.getById(
      id,
      tenantId,
      userId,
    );
    res.status(200).json({
      success: true,
      data: recommendation,
    });
  } catch (error) {
    next(error);
  }
};

export const refreshRecommendationsController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { tenantId, userId } = requireAuth(req);
    const authHeader = req.headers.authorization ?? "";
    const body = (req.body ?? {}) as RefreshRecommendationsBody;

    const result = await recommendationService.refresh({
      tenantId,
      userId,
      authHeader,
      correlationId: req.correlationId,
      activityId: body.activityId,
    });

    res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const applyRecommendationController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { tenantId, userId } = requireAuth(req);
    const authHeader = req.headers.authorization ?? "";
    const id = String(req.params["id"] ?? "");

    const result = await applyService.apply({
      id,
      tenantId,
      userId,
      authHeader,
      correlationId: req.correlationId,
    });

    res.status(200).json({
      success: true,
      message: result.alreadyApplied
        ? "Recommendation was already applied"
        : "Recommendation applied successfully",
      data: {
        recommendation: result.recommendation,
        schedule: result.schedule,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const dismissRecommendationController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { tenantId, userId } = requireAuth(req);
    const id = String(req.params["id"] ?? "");

    const result = await recommendationService.dismiss(id, tenantId, userId);

    res.status(200).json({
      success: true,
      message: result.alreadyDismissed
        ? "Recommendation was already dismissed"
        : "Recommendation dismissed",
      data: result.recommendation,
    });
  } catch (error) {
    next(error);
  }
};
