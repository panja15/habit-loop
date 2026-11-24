import crypto from "node:crypto";
import { Op } from "sequelize";

import { Activity, ActivityLog, OutboxEvent } from "../models/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import sequelize from "../config/db.js";

export const recordManualActivityLog = async ({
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
    throw new AppError("Cannot record log for archived activity", 409, "ACTIVITY_ARCHIVED");
  }

  const transaction = await sequelize.transaction();
  try {
    const log = await ActivityLog.create(
      {
        tenantId,
        activityId,
        userId: activity.userId,
        status: data.status,
        occurredAt: new Date(data.occurredAt),
        source: "manual",
        externalEventId: null,
        notes: data.notes || null,
      },
      { transaction },
    );

    const eventId = crypto.randomUUID();
    const eventPayload = {
      eventId,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId,
      activityId,
      userId: activity.userId,
      logId: log.id,
      status: log.status,
      occurredAt: log.occurredAt.toISOString(),
      source: "manual",
    };

    const outboxEvent = await OutboxEvent.create(
      {
        id: eventId,
        tenantId,
        eventType: "ActivityLogged",
        payload: eventPayload,
        status: "pending",
        attempts: 0,
      },
      { transaction },
    );

    await transaction.commit();

    logger.info({
      correlationId,
      userId,
      tenantId,
      message: `Manual activity log recorded: ${log.id}, outbox event: ${eventId}`,
    });

    return { log, outboxEvent };
  } catch (error) {
    await transaction.rollback();
    logger.error({
      correlationId,
      userId,
      tenantId,
      message: `Failed to record manual activity log: ${error.message}`,
    });
    throw error;
  }
};

export const recordIntegrationActivityLog = async ({
  tenantId,
  userId,
  activityId,
  data,
  correlationId,
}) => {
  // 1. Check for existing event (Idempotent deduplication)
  const existing = await ActivityLog.findOne({
    where: {
      tenantId,
      source: "integration",
      externalEventId: data.externalEventId,
    },
  });

  if (existing) {
    logger.info({
      correlationId,
      tenantId,
      userId,
      message: `Duplicate integration log received for event ${data.externalEventId}. Returning existing record.`,
    });
    return { log: existing, isDuplicate: true };
  }

  // 2. Validate activity existence and tenant/user scoping
  const activity = await Activity.findOne({
    where: { id: activityId, tenantId, userId },
  });

  if (!activity) {
    throw new AppError("Activity not found", 404, "NOT_FOUND");
  }

  if (activity.status === "archived") {
    throw new AppError("Cannot record log for archived activity", 409, "ACTIVITY_ARCHIVED");
  }

  // 3. Atomically create log + outbox event
  const transaction = await sequelize.transaction();
  try {
    const log = await ActivityLog.create(
      {
        tenantId,
        activityId,
        userId,
        status: data.status,
        occurredAt: new Date(data.occurredAt),
        source: "integration",
        externalEventId: data.externalEventId,
        notes: data.notes || null,
      },
      { transaction },
    );

    const eventId = crypto.randomUUID();
    const eventPayload = {
      eventId,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId,
      activityId,
      userId,
      logId: log.id,
      status: log.status,
      occurredAt: log.occurredAt.toISOString(),
      source: "integration",
    };

    const outboxEvent = await OutboxEvent.create(
      {
        id: eventId,
        tenantId,
        eventType: "ActivityLogged",
        payload: eventPayload,
        status: "pending",
        attempts: 0,
      },
      { transaction },
    );

    await transaction.commit();

    logger.info({
      correlationId,
      tenantId,
      userId,
      message: `Integration activity log recorded: ${log.id}, outbox event: ${eventId}`,
    });

    return { log, outboxEvent, isDuplicate: false };
  } catch (error) {
    await transaction.rollback();

    // Handle race condition on concurrent duplicate requests
    if (error.name === "SequelizeUniqueConstraintError") {
      const concurrentExisting = await ActivityLog.findOne({
        where: {
          tenantId,
          source: "integration",
          externalEventId: data.externalEventId,
        },
      });

      if (concurrentExisting) {
        return { log: concurrentExisting, isDuplicate: true };
      }
    }

    logger.error({
      correlationId,
      tenantId,
      userId,
      message: `Failed to record integration activity log: ${error.message}`,
    });
    throw error;
  }
};

export const getActivityLogHistory = async ({
  activityId,
  tenantId,
  userId,
  role,
  query,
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

  const page = query.page || 1;
  const limit = query.limit || 20;
  const offset = (page - 1) * limit;

  const where = {
    tenantId,
    activityId,
  };

  if (query.status) {
    where.status = query.status;
  }

  if (query.startDate && query.endDate) {
    where.occurredAt = {
      [Op.between]: [new Date(query.startDate), new Date(query.endDate)],
    };
  } else if (query.startDate) {
    where.occurredAt = {
      [Op.gte]: new Date(query.startDate),
    };
  } else if (query.endDate) {
    where.occurredAt = {
      [Op.lte]: new Date(query.endDate),
    };
  }

  const { rows, count } = await ActivityLog.findAndCountAll({
    where,
    order: [
      ["occurredAt", "DESC"],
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
