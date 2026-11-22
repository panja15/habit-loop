import { Habit, HabitSchedule, ActivityLog } from "../models/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const createHabit = async ({ tenantId, userId, data, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    message: `Creating habit: "${data.name}" for tenant: ${tenantId}`,
  });

  const habit = await Habit.create({
    tenantId,
    userId,
    name: data.name,
    description: data.description || null,
    status: "active",
  });

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId: habit.id,
    message: `Habit created successfully with ID: ${habit.id}`,
  });

  return habit;
};

export const listHabits = async ({ tenantId, userId, query, correlationId }) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const offset = (page - 1) * limit;

  const where = {
    tenantId,
    userId,
  };

  if (query.status && query.status !== "all") {
    where.status = query.status;
  }

  logger.info({
    correlationId,
    tenantId,
    userId,
    message: `Listing habits for tenant: ${tenantId}, user: ${userId}, page: ${page}`,
  });

  const { rows, count } = await Habit.findAndCountAll({
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
    include: [
      {
        model: HabitSchedule,
        as: "schedules",
        required: false,
      },
    ],
  });

  return {
    items: rows,
    pagination: {
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    },
  };
};

export const getHabitById = async ({ tenantId, userId, habitId, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Fetching habit: ${habitId}`,
  });

  const habit = await Habit.findOne({
    where: {
      id: habitId,
      tenantId,
      userId,
    },
    include: [
      {
        model: HabitSchedule,
        as: "schedules",
        required: false,
      },
      {
        model: ActivityLog,
        as: "logs",
        required: false,
        limit: 10,
        order: [["activityDate", "DESC"]],
      },
    ],
  });

  if (!habit) {
    logger.warn({
      correlationId,
      tenantId,
      userId,
      habitId,
      statusCode: 404,
      message: `Habit ${habitId} not found or access denied for tenant: ${tenantId}, user: ${userId}`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  return habit;
};

export const updateHabit = async ({
  tenantId,
  userId,
  habitId,
  data,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Updating habit: ${habitId}`,
  });

  const habit = await Habit.findOne({
    where: {
      id: habitId,
      tenantId,
      userId,
    },
  });

  if (!habit) {
    logger.warn({
      correlationId,
      tenantId,
      userId,
      habitId,
      statusCode: 404,
      message: `Habit ${habitId} not found for update`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const fieldsToUpdate = {};
  if (data.name !== undefined) fieldsToUpdate.name = data.name;
  if (data.description !== undefined) fieldsToUpdate.description = data.description;
  if (data.status !== undefined) fieldsToUpdate.status = data.status;

  await habit.update(fieldsToUpdate);

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Habit ${habitId} updated successfully`,
  });

  return habit;
};

export const archiveHabit = async ({
  tenantId,
  userId,
  habitId,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Archiving habit: ${habitId}`,
  });

  const habit = await Habit.findOne({
    where: {
      id: habitId,
      tenantId,
      userId,
    },
  });

  if (!habit) {
    logger.warn({
      correlationId,
      tenantId,
      userId,
      habitId,
      statusCode: 404,
      message: `Habit ${habitId} not found for archive`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  await habit.update({ status: "archived" });

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Habit ${habitId} soft archived successfully`,
  });

  return {
    success: true,
    message: "Habit archived successfully",
    id: habit.id,
    status: "archived",
  };
};

