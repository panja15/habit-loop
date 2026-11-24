import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

export class ProcessedEvent extends Model {}

ProcessedEvent.init(
  {
    eventId: {
      type: DataTypes.UUID,
      primaryKey: true,
    },
    eventType: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    processedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    modelName: "ProcessedEvent",
    tableName: "processed_events",
    timestamps: false,
  }
);

export default ProcessedEvent;
