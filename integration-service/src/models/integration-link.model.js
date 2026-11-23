import { DataTypes } from "sequelize";

const IntegrationLinkModel = (sequelize) =>
  sequelize.define(
    "IntegrationLink",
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
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      activityId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "activity_id",
      },
      externalAccountId: {
        type: DataTypes.STRING(120),
        allowNull: false,
        field: "external_account_id",
      },
      eventType: {
        type: DataTypes.STRING(60),
        allowNull: false,
        defaultValue: "workout_completed",
        field: "event_type",
      },
      status: {
        type: DataTypes.ENUM("active", "disabled"),
        allowNull: false,
        defaultValue: "active",
      },
    },
    {
      tableName: "integration_links",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id"],
        },
        {
          fields: ["tenant_id", "integration_id"],
        },
        {
          unique: true,
          fields: ["integration_id", "external_account_id", "event_type"],
        },
      ],
    },
  );

export default IntegrationLinkModel;
