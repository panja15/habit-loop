import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

export class Participation extends Model {}

Participation.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    challengeId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    tenantId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    challengeTenantId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    activityId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    progressCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.ENUM("active", "completed", "left"),
      allowNull: false,
      defaultValue: "active",
    },
    joinedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: "Participation",
    tableName: "participations",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["challengeId", "userId"],
      },
      {
        fields: ["tenantId", "userId"],
      },
      {
        fields: ["activityId", "userId", "status"],
      },
    ],
  }
);

export default Participation;
