import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

export class Challenge extends Model {}

Challenge.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    tenantId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    creatorUserId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    visibility: {
      type: DataTypes.ENUM("private", "public"),
      allowNull: false,
      defaultValue: "private",
    },
    targetCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1,
      },
    },
    startDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    endDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    timezone: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: "UTC",
    },
    status: {
      type: DataTypes.ENUM("active", "cancelled"),
      allowNull: false,
      defaultValue: "active",
    },
  },
  {
    sequelize,
    modelName: "Challenge",
    tableName: "challenges",
    timestamps: true,
    indexes: [
      {
        fields: ["tenantId", "status"],
      },
      {
        fields: ["visibility", "status"],
      },
      {
        fields: ["startDate", "endDate"],
      },
    ],
  }
);

export default Challenge;
