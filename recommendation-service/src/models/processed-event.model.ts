import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export class ProcessedEvent extends Model<
  InferAttributes<ProcessedEvent>,
  InferCreationAttributes<ProcessedEvent>
> {
  declare id: CreationOptional<string>;
  declare eventId: string;
  declare consumer: string;
  declare processedAt: CreationOptional<Date>;
}

export function initProcessedEventModel(
  sequelize: Sequelize,
): typeof ProcessedEvent {
  ProcessedEvent.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      eventId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "event_id",
      },
      consumer: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      processedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: "processed_at",
      },
    },
    {
      sequelize,
      modelName: "ProcessedEvent",
      tableName: "processed_events",
      timestamps: false,
      underscored: true,
      indexes: [
        {
          unique: true,
          fields: ["consumer", "event_id"],
        },
      ],
    },
  );

  return ProcessedEvent;
}
