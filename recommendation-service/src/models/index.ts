import sequelize, { connectDB, syncDB } from "../config/db.js";
import {
  initRecommendationModel,
  Recommendation,
  RECOMMENDATION_TYPES,
  RECOMMENDATION_STATUSES,
  RECOMMENDATION_CONFIDENCES,
  type RecommendationType,
  type RecommendationStatus,
  type RecommendationConfidence,
  type ProposedSchedule,
  type ScheduleSnapshot,
  type ScheduleFrequency,
} from "./recommendation.model.js";
import {
  initRecommendationStateModel,
  RecommendationState,
} from "./recommendation-state.model.js";
import {
  initProcessedEventModel,
  ProcessedEvent,
} from "./processed-event.model.js";

initRecommendationModel(sequelize);
initRecommendationStateModel(sequelize);
initProcessedEventModel(sequelize);

export {
  sequelize,
  connectDB,
  syncDB,
  Recommendation,
  RecommendationState,
  ProcessedEvent,
  RECOMMENDATION_TYPES,
  RECOMMENDATION_STATUSES,
  RECOMMENDATION_CONFIDENCES,
  type RecommendationType,
  type RecommendationStatus,
  type RecommendationConfidence,
  type ProposedSchedule,
  type ScheduleSnapshot,
  type ScheduleFrequency,
};
