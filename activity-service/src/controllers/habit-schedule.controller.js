import {
  createSchedule,
  getSchedules,
  updateSchedule,
  deleteSchedule,
} from "../services/habit-schedule.service.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const createScheduleController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId } = req.params;

    const result = await createSchedule({
      tenantId,
      userId,
      habitId,
      data: req.body,
      correlationId,
    });

    res.status(201).json({
      success: true,
      message: "Schedule created successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in createScheduleController: ${error.message}`,
    });
    next(error);
  }
};

export const getSchedulesController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId } = req.params;

    const result = await getSchedules({
      tenantId,
      userId,
      habitId,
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
      message: `Error in getSchedulesController: ${error.message}`,
    });
    next(error);
  }
};

export const updateScheduleController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId, scheduleId } = req.params;

    const result = await updateSchedule({
      tenantId,
      userId,
      habitId,
      scheduleId,
      data: req.body,
      correlationId,
    });

    res.status(200).json({
      success: true,
      message: "Schedule updated successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in updateScheduleController: ${error.message}`,
    });
    next(error);
  }
};

export const deleteScheduleController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId, scheduleId } = req.params;

    const result = await deleteSchedule({
      tenantId,
      userId,
      habitId,
      scheduleId,
      correlationId,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in deleteScheduleController: ${error.message}`,
    });
    next(error);
  }
};

