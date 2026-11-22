import { DataTypes } from "sequelize";

const ActivityModel = (sequelize) =>
  sequelize.define(
    "Activity",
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
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
        validate: {
          len: [0, 2000],
        },
      },
      category: {
        type: DataTypes.STRING(60),
        allowNull: true,
        validate: {
          len: [0, 60],
        },
      },
      status: {
        type: DataTypes.ENUM("active", "archived"),
        allowNull: false,
        defaultValue: "active",
      },
    },
    {
      tableName: "activities",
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

export default ActivityModel;
