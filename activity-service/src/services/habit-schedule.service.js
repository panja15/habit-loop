import { Habit, HabitSchedule } from "../models/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const createSchedule = async ({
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
    message: `Creating schedule for habit: ${habitId}`,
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
      message: `Habit ${habitId} not found for schedule creation`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const schedule = await HabitSchedule.create({
    habitId,
    frequency: data.frequency,
    daysOfWeek: data.daysOfWeek || null,
    startDate: data.startDate,
    endDate: data.endDate || null,
    reminderTime: data.reminderTime || null,
  });

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    scheduleId: schedule.id,
    message: `Schedule created successfully with ID: ${schedule.id}`,
  });

  return schedule;
};

export const getSchedules = async ({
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
    message: `Retrieving schedules for habit: ${habitId}`,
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
      message: `Habit ${habitId} not found when retrieving schedules`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const schedules = await HabitSchedule.findAll({
    where: {
      habitId,
    },
    order: [["createdAt", "ASC"]],
  });

  return schedules;
};

export const updateSchedule = async ({
  tenantId,
  userId,
  habitId,
  scheduleId,
  data,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    scheduleId,
    message: `Updating schedule: ${scheduleId}`,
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
      message: `Habit ${habitId} not found for schedule update`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const schedule = await HabitSchedule.findOne({
    where: {
      id: scheduleId,
      habitId,
    },
  });

  if (!schedule) {
    logger.warn({
      correlationId,
      tenantId,
      userId,
      habitId,
      scheduleId,
      statusCode: 404,
      message: `Schedule ${scheduleId} not found`,
    });
    throw new AppError("Schedule not found", 404, "NOT_FOUND");
  }

  const fieldsToUpdate = {};
  if (data.frequency !== undefined) fieldsToUpdate.frequency = data.frequency;
  if (data.daysOfWeek !== undefined) fieldsToUpdate.daysOfWeek = data.daysOfWeek;
  if (data.startDate !== undefined) fieldsToUpdate.startDate = data.startDate;
  if (data.endDate !== undefined) fieldsToUpdate.endDate = data.endDate;
  if (data.reminderTime !== undefined) fieldsToUpdate.reminderTime = data.reminderTime;

  await schedule.update(fieldsToUpdate);

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    scheduleId,
    message: `Schedule ${scheduleId} updated successfully`,
  });

  return schedule;
};

export const deleteSchedule = async ({
  tenantId,
  userId,
  habitId,
  scheduleId,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    scheduleId,
    message: `Deleting schedule: ${scheduleId}`,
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
      message: `Habit ${habitId} not found for schedule deletion`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const schedule = await HabitSchedule.findOne({
    where: {
      id: scheduleId,
      habitId,
    },
  });

  if (!schedule) {
    logger.warn({
      correlationId,
      tenantId,
      userId,
      habitId,
      scheduleId,
      statusCode: 404,
      message: `Schedule ${scheduleId} not found for deletion`,
    });
    throw new AppError("Schedule not found", 404, "NOT_FOUND");
  }

  await schedule.destroy();

  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    scheduleId,
    message: `Schedule ${scheduleId} deleted successfully`,
  });

  return {
    success: true,
    message: "Schedule deleted successfully",
    id: scheduleId,
  };
};

