import { DataTypes } from "sequelize";

const ActivityLogModel = (sequelize) =>
  sequelize.define(
    "ActivityLog",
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
        field: "activity_id",
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      status: {
        type: DataTypes.ENUM("completed", "missed"),
        allowNull: false,
      },
      occurredAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "occurred_at",
      },
      source: {
        type: DataTypes.ENUM("manual", "integration"),
        allowNull: false,
        defaultValue: "manual",
      },
      externalEventId: {
        type: DataTypes.STRING(200),
        allowNull: true,
        field: "external_event_id",
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
        validate: {
          len: [0, 1000],
        },
      },
    },
    {
      tableName: "activity_logs",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id"],
        },
        {
          fields: ["user_id"],
        },
        {
          fields: ["tenant_id", "activity_id", "occurred_at", "id"],
        },
        {
          name: "unique_integration_event_per_tenant",
          unique: true,
          fields: ["tenant_id", "source", "external_event_id"],
          where: {
            source: "integration",
          },
        },
      ],
    },
  );

export default ActivityLogModel;
