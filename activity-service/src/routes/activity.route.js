import express from "express";

import habitRoutes from "./habit.routes.js";
import activityLogRoutes from "./activity-log.routes.js";

const router = express.Router();

router.use(habitRoutes);
router.use(activityLogRoutes);

export default router;
