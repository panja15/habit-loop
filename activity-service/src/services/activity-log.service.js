import { Op } from "sequelize";
import { Habit, ActivityLog, sequelize } from "../models/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const recordActivityLog = async ({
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
    message: `Recording ${data.status} activity log on ${data.activityDate} for habit: ${habitId}`,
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
      message: `Habit ${habitId} not found or access denied for activity log`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  // Check duplicate daily log
  const existingLog = await ActivityLog.findOne({
    where: {
      tenantId,
      habitId,
      activityDate: data.activityDate,
    },
  });

  if (existingLog) {
    logger.warn({
      correlationId,
      tenantId,
      habitId,
      activityDate: data.activityDate,
      statusCode: 409,
      message: `Duplicate log rejected: Activity log already recorded for habit ${habitId} on ${data.activityDate}`,
    });
    throw new AppError(
      `Activity log already recorded for this habit on ${data.activityDate}`,
      409,
      "DUPLICATE_ACTIVITY_LOG",
    );
  }

  const status = data.status;
  const source = data.source || "manual";
  let completedAt = null;

  if (status === "completed") {
    completedAt = data.completedAt ? new Date(data.completedAt) : new Date();
  }

  const transaction = await sequelize.transaction();
  try {
    const log = await ActivityLog.create(
      {
        tenantId,
        habitId,
        userId,
        activityDate: data.activityDate,
        status,
        completedAt,
        source,
      },
      { transaction },
    );

    await transaction.commit();

    logger.info({
      correlationId,
      tenantId,
      userId,
      habitId,
      logId: log.id,
      message: `Activity log recorded successfully with ID: ${log.id}`,
    });

    return log;
  } catch (error) {
    await transaction.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      throw new AppError(
        `Activity log already recorded for this habit on ${data.activityDate}`,
        409,
        "DUPLICATE_ACTIVITY_LOG",
      );
    }
    throw error;
  }
};

export const getActivityHistory = async ({
  tenantId,
  userId,
  habitId,
  query,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    habitId,
    message: `Retrieving activity history for habit: ${habitId}`,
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
      message: `Habit ${habitId} not found when retrieving activity history`,
    });
    throw new AppError("Habit not found", 404, "NOT_FOUND");
  }

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const offset = (page - 1) * limit;

  const where = {
    tenantId,
    userId,
    habitId,
  };

  if (query.startDate && query.endDate) {
    where.activityDate = {
      [Op.between]: [query.startDate, query.endDate],
    };
  } else if (query.startDate) {
    where.activityDate = {
      [Op.gte]: query.startDate,
    };
  } else if (query.endDate) {
    where.activityDate = {
      [Op.lte]: query.endDate,
    };
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.source) {
    where.source = query.source;
  }

  const { rows, count } = await ActivityLog.findAndCountAll({
    where,
    limit,
    offset,
    order: [
      ["activityDate", "DESC"],
      ["createdAt", "DESC"],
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

