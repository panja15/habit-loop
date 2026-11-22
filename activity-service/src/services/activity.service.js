import crypto from "node:crypto";
import { Op } from "sequelize";
import {
  sequelize,
  Activity,
  ActivitySchedule,
  ActivityLog,
  OutboxEvent,
} from "../models/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import { eventPublisher } from "../events/eventPublisher.js";

export const createActivity = async ({ tenantId, userId, data, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    message: `Creating activity: "${data.name}" for tenant: ${tenantId}`,
  });

  const transaction = await sequelize.transaction();
  try {
    const activity = await Activity.create(
      {
        tenantId,
        userId,
        name: data.name,
        description: data.description || null,
        category: data.category || null,
        status: "active",
      },
      { transaction },
    );

    let schedule = null;
    if (data.schedule) {
      schedule = await ActivitySchedule.create(
        {
          tenantId,
          activityId: activity.id,
          frequency: data.schedule.frequency,
          daysOfWeek: data.schedule.daysOfWeek || null,
          timeOfDay: data.schedule.timeOfDay || null,
          timezone: data.schedule.timezone || "UTC",
          startDate: data.schedule.startDate,
          endDate: data.schedule.endDate || null,
        },
        { transaction },
      );
    }

    await transaction.commit();

    logger.info({
      correlationId,
      tenantId,
      userId,
      activityId: activity.id,
      message: `Activity created successfully with ID: ${activity.id}`,
    });

    return {
      ...activity.toJSON(),
      schedule: schedule ? schedule.toJSON() : null,
    };
  } catch (error) {
    await transaction.rollback();
    logger.error({
      correlationId,
      tenantId,
      userId,
      message: `Failed to create activity: ${error.message}`,
    });
    throw error;
  }
};

export const listActivities = async ({ tenantId, userId, query, correlationId }) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const offset = (page - 1) * limit;

  const where = { tenantId };
  if (query.status && query.status !== "all") {
    where.status = query.status;
  }
  if (query.category) {
    where.category = query.category;
  }

  logger.info({
    correlationId,
    tenantId,
    userId,
    message: `Listing activities for tenant: ${tenantId}, page: ${page}, limit: ${limit}`,
  });

  const { rows, count } = await Activity.findAndCountAll({
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
    include: [
      {
        model: ActivitySchedule,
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

export const getActivityById = async ({ tenantId, activityId, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Fetching activity by ID: ${activityId} for tenant: ${tenantId}`,
  });

  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
    include: [
      {
        model: ActivitySchedule,
        as: "schedules",
        required: false,
      },
      {
        model: ActivityLog,
        as: "logs",
        required: false,
        limit: 10,
        order: [["occurredAt", "DESC"]],
      },
    ],
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found for tenant ${tenantId}`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  return activity;
};

export const updateActivity = async ({ tenantId, activityId, data, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Updating activity: ${activityId}`,
  });

  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found for update`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  const fieldsToUpdate = {};
  if (data.name !== undefined) fieldsToUpdate.name = data.name;
  if (data.description !== undefined) fieldsToUpdate.description = data.description;
  if (data.category !== undefined) fieldsToUpdate.category = data.category;
  if (data.status !== undefined) fieldsToUpdate.status = data.status;

  await activity.update(fieldsToUpdate);

  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Activity ${activityId} updated successfully`,
  });

  return activity;
};

export const archiveActivity = async ({ tenantId, activityId, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Archiving activity: ${activityId}`,
  });

  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found for archive`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  await activity.update({ status: "archived" });

  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Activity ${activityId} archived successfully`,
  });

  return {
    success: true,
    message: "Activity archived successfully",
    id: activity.id,
    status: "archived",
  };
};

export const upsertSchedule = async ({ tenantId, activityId, data, correlationId }) => {
  logger.info({
    correlationId,
    tenantId,
    activityId,
    message: `Creating/updating schedule for activity: ${activityId}`,
  });

  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found for schedule upsert`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  const transaction = await sequelize.transaction();
  try {
    let schedule = await ActivitySchedule.findOne({
      where: {
        activityId,
        tenantId,
      },
      transaction,
    });

    if (schedule) {
      await schedule.update(
        {
          frequency: data.frequency,
          daysOfWeek: data.daysOfWeek || null,
          timeOfDay: data.timeOfDay || null,
          timezone: data.timezone || "UTC",
          startDate: data.startDate,
          endDate: data.endDate || null,
        },
        { transaction },
      );
    } else {
      schedule = await ActivitySchedule.create(
        {
          tenantId,
          activityId,
          frequency: data.frequency,
          daysOfWeek: data.daysOfWeek || null,
          timeOfDay: data.timeOfDay || null,
          timezone: data.timezone || "UTC",
          startDate: data.startDate,
          endDate: data.endDate || null,
        },
        { transaction },
      );
    }

    await transaction.commit();

    logger.info({
      correlationId,
      tenantId,
      activityId,
      scheduleId: schedule.id,
      message: `Schedule configured successfully for activity: ${activityId}`,
    });

    return schedule;
  } catch (error) {
    await transaction.rollback();
    logger.error({
      correlationId,
      tenantId,
      activityId,
      message: `Failed to configure schedule: ${error.message}`,
    });
    throw error;
  }
};

export const recordActivityLog = async ({
  tenantId,
  userId,
  activityId,
  data,
  correlationId,
}) => {
  logger.info({
    correlationId,
    tenantId,
    userId,
    activityId,
    message: `Recording ${data.status} log for activity ${activityId} (source: ${data.source || "manual"})`,
  });

  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found for log recording`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  const source = data.source || "manual";
  const externalEventId = data.externalEventId || null;
  const occurredAt = data.occurredAt ? new Date(data.occurredAt) : new Date();

  // Deduplication check for integration events
  if (source === "integration" && externalEventId) {
    const existingLog = await ActivityLog.findOne({
      where: {
        tenantId,
        source: "integration",
        externalEventId,
      },
    });

    if (existingLog) {
      logger.info({
        correlationId,
        tenantId,
        externalEventId,
        logId: existingLog.id,
        message: `Idempotent deduplication: duplicate integration event ignored for externalEventId: ${externalEventId}`,
      });
      return {
        log: existingLog,
        duplicate: true,
        message: "Integration event already recorded (idempotent)",
      };
    }
  }

  const transaction = await sequelize.transaction();
  let logRecord;
  let outboxRecord;
  const eventId = crypto.randomUUID();

  try {
    logRecord = await ActivityLog.create(
      {
        tenantId,
        activityId,
        userId,
        status: data.status,
        occurredAt,
        source,
        externalEventId,
        notes: data.notes || null,
      },
      { transaction },
    );

    const eventPayload = {
      eventId,
      eventType: "ActivityLogged",
      tenantId,
      activityId,
      userId,
      logId: logRecord.id,
      status: logRecord.status,
      occurredAt: logRecord.occurredAt,
      source: logRecord.source,
    };

    outboxRecord = await OutboxEvent.create(
      {
        id: eventId,
        tenantId,
        eventType: "ActivityLogged",
        payload: eventPayload,
        status: "pending",
      },
      { transaction },
    );

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    logger.error({
      correlationId,
      tenantId,
      activityId,
      message: `Failed to record activity log: ${error.message}`,
    });
    throw error;
  }

  // Publish event asynchronously via EventPublisher
  try {
    const publishResult = await eventPublisher.publishActivityLogged(
      {
        eventId,
        tenantId,
        activityId,
        userId,
        logId: logRecord.id,
        status: logRecord.status,
        occurredAt: logRecord.occurredAt,
        source: logRecord.source,
      },
      { correlationId },
    );

    if (publishResult.success && outboxRecord) {
      await outboxRecord.update({ status: "published" });
    }
  } catch (publishError) {
    logger.error({
      correlationId,
      tenantId,
      eventId,
      message: `Asynchronous event publishing failed: ${publishError.message}. Event stored in transactional outbox for replay.`,
    });
  }

  logger.info({
    correlationId,
    tenantId,
    activityId,
    logId: logRecord.id,
    message: `Activity log recorded successfully with ID: ${logRecord.id}`,
  });

  return {
    log: logRecord,
    duplicate: false,
    event: {
      eventId,
      eventType: "ActivityLogged",
    },
  };
};

export const getActivityLogs = async ({
  tenantId,
  activityId,
  query,
  correlationId,
}) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const offset = (page - 1) * limit;

  // Verify activity exists and belongs to tenant
  const activity = await Activity.findOne({
    where: {
      id: activityId,
      tenantId,
    },
  });

  if (!activity) {
    logger.warn({
      correlationId,
      tenantId,
      activityId,
      statusCode: 404,
      message: `Activity ${activityId} not found when listing logs`,
    });
    throw new AppError("Activity not found", 404, "ACTIVITY_NOT_FOUND");
  }

  const where = {
    activityId,
    tenantId,
  };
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
      ["occurredAt", "DESC"],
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
