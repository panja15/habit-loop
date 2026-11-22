import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  habitIdParamSchema,
  recordActivityLogSchema,
  logHistoryQuerySchema,
} from "../schema/index.js";
import { 
  recordLogController,
  } from "../controllers/activity.controller.js";

const router = express.Router({ mergeParams: true });

router.use(authenticate);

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
