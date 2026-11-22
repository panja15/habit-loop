import {
  createActivity,
  listActivities,
  getActivityById,
  updateActivity,
  archiveActivity,
  upsertSchedule,
  recordActivityLog,
  getActivityLogs,
} from "../services/activity.service.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const createActivityController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;

    const result = await createActivity({
      tenantId,
      userId,
      data: req.body,
      correlationId,
    });

    res.status(201).json({
      success: true,
      message: "Activity created successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in createActivityController: ${error.message}`,
    });
    next(error);
  }
};

export const listActivitiesController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;

    const result = await listActivities({
      tenantId,
      userId,
      query: req.query,
      correlationId,
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in listActivitiesController: ${error.message}`,
    });
    next(error);
  }
};

export const getActivityByIdController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await getActivityById({
      tenantId,
      activityId,
      correlationId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in getActivityByIdController: ${error.message}`,
    });
    next(error);
  }
};

export const updateActivityController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await updateActivity({
      tenantId,
      activityId,
      data: req.body,
      correlationId,
    });

    res.status(200).json({
      success: true,
      message: "Activity updated successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in updateActivityController: ${error.message}`,
    });
    next(error);
  }
};

export const archiveActivityController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await archiveActivity({
      tenantId,
      activityId,
      correlationId,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in archiveActivityController: ${error.message}`,
    });
    next(error);
  }
};

export const upsertScheduleController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await upsertSchedule({
      tenantId,
      activityId,
      data: req.body,
      correlationId,
    });

    res.status(200).json({
      success: true,
      message: "Schedule configured successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in upsertScheduleController: ${error.message}`,
    });
    next(error);
  }
};

export const recordLogController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await recordActivityLog({
      tenantId,
      userId,
      activityId,
      data: req.body,
      correlationId,
    });

    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      message: result.duplicate
        ? "Activity log already recorded (idempotent)"
        : "Activity log recorded successfully",
      data: result.log,
      event: result.event,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in recordLogController: ${error.message}`,
    });
    next(error);
  }
};

export const getActivityLogsController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { tenantId } = req.user;
    const { id: activityId } = req.params;

    const result = await getActivityLogs({
      tenantId,
      activityId,
      query: req.query,
      correlationId,
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in getActivityLogsController: ${error.message}`,
    });
    next(error);
  }
};
