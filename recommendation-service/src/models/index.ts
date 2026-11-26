import sequelize, { connectDB, syncDB } from "../config/db.js";
import {
  initRecommendationModel,
  Recommendation,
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
};
