import { DataTypes } from "sequelize";

const ReceivedEventModel = (sequelize) =>
  sequelize.define(
    "ReceivedEvent",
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
      integrationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "integration_id",
      },
      provider: {
        type: DataTypes.STRING(60),
        allowNull: false,
      },
      externalEventId: {
        type: DataTypes.STRING(200),
        allowNull: false,
        field: "external_event_id",
      },
      rawPayload: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: "raw_payload",
      },
      normalizedPayload: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: "normalized_payload",
      },
      status: {
        type: DataTypes.ENUM("received", "published", "publish_failed", "rejected"),
        allowNull: false,
        defaultValue: "received",
      },
      failureReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "failure_reason",
      },
      receivedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: "received_at",
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
    },
    {
      tableName: "received_events",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id"],
        },
        {
          unique: true,
          fields: ["tenant_id", "integration_id", "external_event_id"],
        },
        {
          fields: ["tenant_id", "integration_id", "received_at", "id"],
        },
      ],
    },
  );

export default ReceivedEventModel;
