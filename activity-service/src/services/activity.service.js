import sequelize from "../config/db.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import { Activity, ActivitySchedule } from "../models/index.js";

export const createActivity = async ({
  tenantId,
  userId,
  data,
  correlationId,
}) => {
  const transaction = await sequelize.transaction();
  try {
    const { schedule: scheduleData, ...activityFields } = data;

    const activity = await Activity.create(
      {
        ...activityFields,
        tenantId,
        userId,
      },
      { transaction },
    );

    let schedule = null;
    if (scheduleData) {
      schedule = await ActivitySchedule.create(
        {
          ...scheduleData,
          tenantId,
          activityId: activity.id,
        },
        { transaction },
      );
    }

    await transaction.commit();

    logger.info({
      correlationId,
      userId,
      tenantId,
      message: `Activity created: ${activity.id}`,
    });

    return {
      ...activity.toJSON(),
      schedule: schedule ? schedule.toJSON() : null,
    };
  } catch (error) {
    await transaction.rollback();
    logger.error({
      correlationId,
      userId,
      tenantId,
      message: `Failed to create activity: ${error.message}`,
    });
    throw error;
  }
};

export const listActivities = async ({
  tenantId,
  userId,
  role,
  query,
  correlationId,
}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const offset = (page - 1) * limit;

  const where = { tenantId };
  if (role !== "admin") {
    where.userId = userId;
  }
  if (query.status) {
    where.status = query.status;
  }

  const { rows, count } = await Activity.findAndCountAll({
    where,
    include: [{ model: ActivitySchedule, as: "schedule" }],
    order: [
      ["createdAt", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset,
  });

  return {
    items: rows,
    pagination: {
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit) || 1,
    },
  };
};

export const getActivityById = async ({
  id,
  tenantId,
  userId,
  role,
  correlationId,
}) => {
  const activity = await Activity.findOne({
    where: { id, tenantId },
    include: [{ model: ActivitySchedule, as: "schedule" }],
  });

  if (!activity) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (role !== "admin" && activity.userId !== userId) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  return activity;
};

export const updateActivity = async ({
  id,
  tenantId,
  userId,
  role,
  data,
  correlationId,
}) => {
  const activity = await Activity.findOne({
    where: { id, tenantId },
  });

  if (!activity) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (role !== "admin" && activity.userId !== userId) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (activity.status === "archived") {
    throw new AppError("Cannot update archived activity", 409, "ACTIVITY_ARCHIVED");
  }

  const updateFields = {};
  if (data.name !== undefined) updateFields.name = data.name;
  if (data.description !== undefined) updateFields.description = data.description;
  if (data.category !== undefined) updateFields.category = data.category;

  await activity.update(updateFields);

  logger.info({
    correlationId,
    userId,
    tenantId,
    message: `Activity updated: ${activity.id}`,
  });

  return activity;
};

export const archiveActivity = async ({
  id,
  tenantId,
  userId,
  role,
  correlationId,
}) => {
  const activity = await Activity.findOne({
    where: { id, tenantId },
  });

  if (!activity) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (role !== "admin" && activity.userId !== userId) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (activity.status !== "archived") {
    await activity.update({ status: "archived" });
    logger.info({
      correlationId,
      userId,
      tenantId,
      message: `Activity archived: ${activity.id}`,
    });
  }

  return true;
};

export const upsertSchedule = async ({
  activityId,
  tenantId,
  userId,
  role,
  data,
  correlationId,
}) => {
  const activity = await Activity.findOne({
    where: { id: activityId, tenantId },
  });

  if (!activity) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (role !== "admin" && activity.userId !== userId) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (activity.status === "archived") {
    throw new AppError("Cannot configure schedule on archived activity", 409, "ACTIVITY_ARCHIVED");
  }

  const existingSchedule = await ActivitySchedule.findOne({
    where: { activityId, tenantId },
  });

  let schedule;
  let isCreated = false;
  if (existingSchedule) {
    schedule = await existingSchedule.update({
      frequency: data.frequency,
      daysOfWeek: data.daysOfWeek ?? null,
      timeOfDay: data.timeOfDay ?? null,
      timezone: data.timezone ?? null,
      startDate: data.startDate,
      endDate: data.endDate ?? null,
    });
  } else {
    schedule = await ActivitySchedule.create({
      ...data,
      activityId,
      tenantId,
    });
    isCreated = true;
  }

  logger.info({
    correlationId,
    userId,
    tenantId,
    message: `Schedule ${isCreated ? "created" : "updated"} for activity ${activityId}`,
  });

  return { schedule, isCreated };
};
