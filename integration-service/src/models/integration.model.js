import { DataTypes } from "sequelize";

const IntegrationModel = (sequelize) =>
  sequelize.define(
    "Integration",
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
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      name: {
        type: DataTypes.STRING(120),
        allowNull: false,
        validate: {
          notEmpty: true,
          len: [1, 120],
        },
        set(value) {
          this.setDataValue("name", typeof value === "string" ? value.trim() : value);
        },
      },
      provider: {
        type: DataTypes.STRING(60),
        allowNull: false,
        defaultValue: "mock",
      },
      status: {
        type: DataTypes.ENUM("active", "disabled", "revoked"),
        allowNull: false,
        defaultValue: "active",
      },
      webhookSecretEncrypted: {
        type: DataTypes.TEXT,
        allowNull: false,
        field: "webhook_secret_encrypted",
      },
      secretLastRotatedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "secret_last_rotated_at",
      },
    },
    {
      tableName: "integrations",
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
          fields: ["tenant_id", "user_id", "status"],
        },
      ],
    },
  );

export default IntegrationModel;
