import { DataTypes } from "sequelize";

const ActivityScheduleModel = (sequelize) =>
  sequelize.define(
    "ActivitySchedule",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      tenantId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "tenant_id",
      },
      activityId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        field: "activity_id",
      },
      frequency: {
        type: DataTypes.ENUM("daily", "weekly", "custom"),
        allowNull: false,
      },
      daysOfWeek: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: "days_of_week",
      },
      timeOfDay: {
        type: DataTypes.STRING(10),
        allowNull: true,
        field: "time_of_day",
      },
      timezone: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      startDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        field: "start_date",
      },
      endDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: "end_date",
      },
    },
    {
      tableName: "activity_schedules",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id"],
        },
        {
          unique: true,
          fields: ["activity_id"],
        },
      ],
    },
  );

export default ActivityScheduleModel;
