import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createHabitSchema,
  updateHabitSchema,
  habitIdParamSchema,
  listHabitsQuerySchema,
  createScheduleSchema,
  updateScheduleSchema,
  scheduleParamsSchema,
  scheduleIdParamSchema,
  recordActivityLogSchema,
  logHistoryQuerySchema,
} from "../schema/index.js";
import {
  createHabitController,
  listHabitsController,
  getHabitByIdController,
  updateHabitController,
  archiveHabitController,
} from "../controllers/habit.controller.js";
import {
  createScheduleController,
  getSchedulesController,
  updateScheduleController,
  deleteScheduleController,
} from "../controllers/habit-schedule.controller.js";
import {
  recordLogController,
  getActivityHistoryController,
} from "../controllers/activity-log.controller.js";

const router = express.Router();

router.use(authenticate);

// Habit CRUD
router.post(
  "/",
  validate(createHabitSchema, "body"),
  createHabitController,
);

router.get(
  "/",
  validate(listHabitsQuerySchema, "query"),
  listHabitsController,
);

router.get(
  "/:id",
  validate(habitIdParamSchema, "params"),
  getHabitByIdController,
);

router.put(
  "/:id",
  validate(habitIdParamSchema, "params"),
  validate(updateHabitSchema, "body"),
  updateHabitController,
);

router.delete(
  "/:id",
  validate(habitIdParamSchema, "params"),
  archiveHabitController,
);

// Schedule sub-routes
router.post(
  "/:id/schedules",
  validate(scheduleParamsSchema, "params"),
  validate(createScheduleSchema, "body"),
  createScheduleController,
);

router.get(
  "/:id/schedules",
  validate(scheduleParamsSchema, "params"),
  getSchedulesController,
);

router.put(
  "/:id/schedules/:scheduleId",
  validate(scheduleIdParamSchema, "params"),
  validate(updateScheduleSchema, "body"),
  updateScheduleController,
);

router.delete(
  "/:id/schedules/:scheduleId",
  validate(scheduleIdParamSchema, "params"),
  deleteScheduleController,
);

// Activity Log sub-routes
router.post(
  "/:id/logs",
  validate(habitIdParamSchema, "params"),
  validate(recordActivityLogSchema, "body"),
  recordLogController,
);

router.get(
  "/:id/logs",
  validate(habitIdParamSchema, "params"),
  validate(logHistoryQuerySchema, "query"),
  getActivityHistoryController,
);

export default router;

