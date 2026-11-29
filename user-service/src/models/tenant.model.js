import { DataTypes } from "sequelize";

const TenantModel = (sequelize) =>
  sequelize.define(
    "Tenant",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM("active", "suspended"),
        defaultValue: "active",
        allowNull: false,
      },
    },
    {
      tableName: "tenants",
      timestamps: true,
      underscored: true,
    },
  );

export default TenantModel;
