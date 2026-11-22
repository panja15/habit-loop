import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createActivitySchema,
  updateActivitySchema,
  activityIdParamSchema,
  listActivitiesQuerySchema,
  upsertScheduleSchema,
  scheduleParamsSchema,
  recordManualLogSchema,
  logHistoryQuerySchema,
} from "../schema/index.js";
import {
  createActivityController,
  listActivitiesController,
  getActivityByIdController,
  updateActivityController,
  archiveActivityController,
  upsertScheduleController,
} from "../controllers/activity.controller.js";
import {
  recordManualLogController,
  getActivityHistoryController,
} from "../controllers/activity-log.controller.js";

const router = express.Router();

router.use(authenticate);

// Activity CRUD
router.post(
  "/",
  validate(createActivitySchema, "body"),
  createActivityController,
);

router.get(
  "/",
  validate(listActivitiesQuerySchema, "query"),
  listActivitiesController,
);

router.get(
  "/:id",
  validate(activityIdParamSchema, "params"),
  getActivityByIdController,
);

router.patch(
  "/:id",
  validate(activityIdParamSchema, "params"),
  validate(updateActivitySchema, "body"),
  updateActivityController,
);

router.delete(
  "/:id",
  validate(activityIdParamSchema, "params"),
  archiveActivityController,
);

// Schedule sub-route (singular /schedule per task spec)
router.put(
  "/:id/schedule",
  validate(scheduleParamsSchema, "params"),
  validate(upsertScheduleSchema, "body"),
  upsertScheduleController,
);

// Activity Logs sub-routes
router.post(
  "/:id/logs",
  validate(activityIdParamSchema, "params"),
  validate(recordManualLogSchema, "body"),
  recordManualLogController,
);

router.get(
  "/:id/logs",
  validate(activityIdParamSchema, "params"),
  validate(logHistoryQuerySchema, "query"),
  getActivityHistoryController,
);

export default router;
