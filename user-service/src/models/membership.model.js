import { DataTypes } from "sequelize";

const MembershipModel = (sequelize) =>
  sequelize.define(
    "Membership",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "user_id",
      },
      tenantId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "tenant_id",
      },
      role: {
        type: DataTypes.ENUM("admin", "member"),
        allowNull: false,
        defaultValue: "member",
      },
      status: {
        type: DataTypes.ENUM("active", "pending", "suspended"),
        allowNull: false,
        defaultValue: "active",
      },
    },
    {
      tableName: "memberships",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          unique: true,
          fields: ["user_id", "tenant_id"],
        },
        {
          fields: ["tenant_id", "status"],
        },
      ],
    },
  );


  export default MembershipModel;