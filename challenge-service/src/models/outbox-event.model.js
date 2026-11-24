import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

export class OutboxEvent extends Model {}

OutboxEvent.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    aggregateType: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    aggregateId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    eventType: {
      type: DataTypes.STRING(64),
      allowNull: false,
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
    retryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lastError: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    publishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: "OutboxEvent",
    tableName: "outbox_events",
    timestamps: true,
    indexes: [
      {
        fields: ["status", "createdAt"],
      },
    ],
  }
);

export default OutboxEvent;
