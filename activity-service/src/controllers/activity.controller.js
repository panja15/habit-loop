import {
  createActivity,
  listActivities,
  getActivityById,
  updateActivity,
  archiveActivity,
  upsertSchedule,
} from "../services/activity.service.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const createActivityController = async (req, res, next) => {
  try {
    const { id: userId, tenantId } = req.user;
    const activity = await createActivity({
      tenantId,
      userId,
      data: req.body,
      correlationId: req.correlationId,
    });

    res.status(201).json({
      success: true,
      message: "Activity created successfully",
      data: activity,
    });
  } catch (error) {
    next(error);
  }
};

export const listActivitiesController = async (req, res, next) => {
  try {
    const { id: userId, tenantId, role } = req.user;
    const result = await listActivities({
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

export const getActivityByIdController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { id: userId, tenantId, role } = req.user;

    const activity = await getActivityById({
      id,
      tenantId,
      userId,
      role,
      correlationId: req.correlationId,
    });

    res.status(200).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
};

export const updateActivityController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { id: userId, tenantId, role } = req.user;

    const activity = await updateActivity({
      id,
      tenantId,
      userId,
      role,
      data: req.body,
      correlationId: req.correlationId,
    });

    res.status(200).json({
      success: true,
      message: "Activity updated successfully",
      data: activity,
    });
  } catch (error) {
    next(error);
  }
};

export const archiveActivityController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { id: userId, tenantId, role } = req.user;

    await archiveActivity({
      id,
      tenantId,
      userId,
      role,
      correlationId: req.correlationId,
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const upsertScheduleController = async (req, res, next) => {
  try {
    const { id: activityId } = req.params;
    const { id: userId, tenantId, role } = req.user;

    const { schedule, isCreated } = await upsertSchedule({
      activityId,
      tenantId,
      userId,
      role,
      data: req.body,
      correlationId: req.correlationId,
    });

    res.status(isCreated ? 201 : 200).json({
      success: true,
      message: "Schedule configured successfully",
      data: schedule,
    });
  } catch (error) {
    next(error);
  }
};
