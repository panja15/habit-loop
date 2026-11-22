import sequelize, { connectDB, syncDB } from "../config/db.js";
import ActivityModel from "./activity.model.js";
import ActivityScheduleModel from "./activity-schedule.model.js";
import ActivityLogModel from "./activity-log.model.js";
import OutboxEventModel from "./outbox-event.model.js";

const Activity = ActivityModel(sequelize);
const ActivitySchedule = ActivityScheduleModel(sequelize);
const ActivityLog = ActivityLogModel(sequelize);
const OutboxEvent = OutboxEventModel(sequelize);

// Associations
Activity.hasOne(ActivitySchedule, {
  foreignKey: "activityId",
  as: "schedule",
  onDelete: "CASCADE",
});
ActivitySchedule.belongsTo(Activity, {
  foreignKey: "activityId",
  as: "activity",
});

Activity.hasMany(ActivityLog, {
  foreignKey: "activityId",
  as: "logs",
  onDelete: "CASCADE",
});
ActivityLog.belongsTo(Activity, {
  foreignKey: "activityId",
  as: "activity",
});

export {
  sequelize,
  connectDB,
  syncDB,
  Activity,
  ActivitySchedule,
  ActivityLog,
  OutboxEvent,
};
