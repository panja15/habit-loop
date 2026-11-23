import { DataTypes } from "sequelize";

const OutboxEventModel = (sequelize) =>
  sequelize.define(
    "OutboxEvent",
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
      eventType: {
        type: DataTypes.STRING(100),
        allowNull: false,
        defaultValue: "IntegrationEventReceived",
        field: "event_type",
      },
      payload: {
        type: DataTypes.JSONB,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM("pending", "published", "failed"),
        allowNull: false,
        defaultValue: "pending",
      },
      attempts: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      lastError: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "last_error",
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
    },
    {
      tableName: "outbox_events",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id"],
        },
        {
          fields: ["status", "created_at"],
        },
      ],
    },
  );

export default OutboxEventModel;
