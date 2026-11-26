import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export const RECOMMENDATION_TYPES = [
  "timing_shift",
  "frequency_reduce",
  "days_adjust",
] as const;
export type RecommendationType = (typeof RECOMMENDATION_TYPES)[number];

export const RECOMMENDATION_STATUSES = [
  "pending",
  "applying",
  "applied",
  "dismissed",
  "superseded",
  "expired",
] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

export const RECOMMENDATION_CONFIDENCES = ["low", "medium", "high"] as const;
export type RecommendationConfidence = (typeof RECOMMENDATION_CONFIDENCES)[number];

export type ScheduleFrequency = "daily" | "weekly" | "custom";

export interface ProposedSchedule {
  frequency?: ScheduleFrequency;
  daysOfWeek?: number[] | null;
  timeOfDay?: string | null;
  timezone?: string | null;
}

export interface ScheduleSnapshot {
  frequency: ScheduleFrequency;
  daysOfWeek: number[] | null;
  timeOfDay: string | null;
  timezone: string | null;
  startDate: string;
  endDate: string | null;
}

export class Recommendation extends Model<
  InferAttributes<Recommendation>,
  InferCreationAttributes<Recommendation>
> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare userId: string;
  declare activityId: string;
  declare type: RecommendationType;
  declare status: CreationOptional<RecommendationStatus>;
  declare title: string;
  declare reason: string;
  declare confidence: RecommendationConfidence;
  declare evidence: Record<string, unknown>;
  declare proposedSchedule: ProposedSchedule;
  declare scheduleSnapshot: ScheduleSnapshot;
  declare contentHash: string;
  declare generatedAt: Date;
  declare expiresAt: Date;
  declare respondedAt: CreationOptional<Date | null>;
  declare applyingAt: CreationOptional<Date | null>;
  declare appliedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initRecommendationModel(sequelize: Sequelize): typeof Recommendation {
  Recommendation.init(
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
      type: {
        type: DataTypes.ENUM(...RECOMMENDATION_TYPES),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(...RECOMMENDATION_STATUSES),
        allowNull: false,
        defaultValue: "pending",
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      reason: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      confidence: {
        type: DataTypes.ENUM(...RECOMMENDATION_CONFIDENCES),
        allowNull: false,
      },
      evidence: {
        type: DataTypes.JSONB,
        allowNull: false,
      },
      proposedSchedule: {
        type: DataTypes.JSONB,
        allowNull: false,
        field: "proposed_schedule",
      },
      scheduleSnapshot: {
        type: DataTypes.JSONB,
        allowNull: false,
        field: "schedule_snapshot",
      },
      contentHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        field: "content_hash",
      },
      generatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "generated_at",
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "expires_at",
      },
      respondedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "responded_at",
      },
      applyingAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "applying_at",
      },
      appliedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "applied_at",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      modelName: "Recommendation",
      tableName: "recommendations",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id", "user_id", "status"],
        },
        {
          fields: ["tenant_id", "user_id", "activity_id"],
        },
      ],
    },
  );

  return Recommendation;
}
