import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export class RecommendationState extends Model<
  InferAttributes<RecommendationState>,
  InferCreationAttributes<RecommendationState>
> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare userId: string;
  declare activityId: string;
  declare eventsSinceGeneration: CreationOptional<number>;
  declare lastEventAt: CreationOptional<Date | null>;
  declare lastGeneratedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initRecommendationStateModel(
  sequelize: Sequelize,
): typeof RecommendationState {
  RecommendationState.init(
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
      activityId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "activity_id",
      },
      eventsSinceGeneration: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "events_since_generation",
      },
      lastEventAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "last_event_at",
      },
      lastGeneratedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "last_generated_at",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      modelName: "RecommendationState",
      tableName: "recommendation_states",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          unique: true,
          fields: ["tenant_id", "user_id", "activity_id"],
        },
      ],
    },
  );

  return RecommendationState;
}
