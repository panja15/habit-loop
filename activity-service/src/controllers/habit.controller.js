import {
  createHabit,
  listHabits,
  getHabitById,
  updateHabit,
  archiveHabit,
} from "../services/habit.service.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const createHabitController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;

    const result = await createHabit({
      tenantId,
      userId,
      data: req.body,
      correlationId,
    });

    res.status(201).json({
      success: true,
      message: "Habit created successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in createHabitController: ${error.message}`,
    });
    next(error);
  }
};

export const listHabitsController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;

    const result = await listHabits({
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
      message: `Error in listHabitsController: ${error.message}`,
    });
    next(error);
  }
};

export const getHabitByIdController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId } = req.params;

    const result = await getHabitById({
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
      message: `Error in getHabitByIdController: ${error.message}`,
    });
    next(error);
  }
};

export const updateHabitController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId } = req.params;

    const result = await updateHabit({
      tenantId,
      userId,
      habitId,
      data: req.body,
      correlationId,
    });

    res.status(200).json({
      success: true,
      message: "Habit updated successfully",
      data: result,
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in updateHabitController: ${error.message}`,
    });
    next(error);
  }
};

export const archiveHabitController = async (req, res, next) => {
  try {
    const correlationId = req.correlationId;
    const { id: userId, tenantId } = req.user;
    const { id: habitId } = req.params;

    const result = await archiveHabit({
      tenantId,
      userId,
      habitId,
      correlationId,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Error in archiveHabitController: ${error.message}`,
    });
    next(error);
  }
};

