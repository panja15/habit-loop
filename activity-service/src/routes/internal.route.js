import express from "express";
import { requireServiceToken } from "../middlewares/internal-auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { recordInternalLogSchema } from "../schema/index.js";
import { recordInternalLogController } from "../controllers/activity-log.controller.js";

const router = express.Router();

router.post(
  "/activity-logs",
  requireServiceToken,
  validate(recordInternalLogSchema, "body"),
  recordInternalLogController,
);

export default router;
