import crypto from "node:crypto";
import { config } from "../config/index.js";
import {
  recordManualActivityLog,
  recordIntegrationActivityLog,
  getActivityLogHistory,
} from "../services/activity-log.service.js";

const timingSafeTokenCheck = (providedToken, expectedToken) => {
  if (!providedToken || !expectedToken) return false;
  try {
    const providedBuf = Buffer.from(providedToken);
    const expectedBuf = Buffer.from(expectedToken);
    if (providedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch {
    return false;
  }
};

export const recordManualLogController = async (req, res, next) => {
  try {
    const { id: activityId } = req.params;
    const { id: userId, tenantId, role } = req.user;

    const { log } = await recordManualActivityLog({
      activityId,
      tenantId,
      userId,
      role,
      data: req.body,
      correlationId: req.correlationId,
    });

    res.status(201).json({
      success: true,
      message: "Activity log recorded successfully",
      data: log,
    });
  } catch (error) {
    next(error);
  }
};

export const getActivityHistoryController = async (req, res, next) => {
  try {
    const { id: activityId } = req.params;
    const { id: userId, tenantId, role } = req.user;

    const result = await getActivityLogHistory({
      activityId,
      tenantId,
      userId,
      role,
      query: req.query,
      correlationId: req.correlationId,
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const recordInternalLogController = async (req, res, next) => {
  try {
    const serviceToken = req.headers["x-service-token"];
    if (!timingSafeTokenCheck(serviceToken, config.INTERNAL_SERVICE_TOKEN)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or missing service token",
        errorCode: "UNAUTHORIZED",
      });
    }

    const { tenantId, userId, activityId, ...logData } = req.body;

    const { log, isDuplicate } = await recordIntegrationActivityLog({
      tenantId,
      userId,
      activityId,
      data: {
        ...logData,
        externalEventId: logData.externalEventId,
      },
      correlationId: req.correlationId,
    });

    const statusCode = isDuplicate ? 200 : 201;
    const message = isDuplicate
      ? "Activity log already recorded (duplicate event)"
      : "Integration activity log recorded successfully";

    res.status(statusCode).json({
      success: true,
      message,
      data: log,
    });
  } catch (error) {
    next(error);
  }
};
