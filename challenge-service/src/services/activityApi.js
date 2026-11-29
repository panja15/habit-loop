import axios from "axios";
import { config } from "../config/index.js";
import { AppError } from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export class ActivityApiClient {
  static async verifyActivity(activityId, authToken) {
    const url = `${config.ACTIVITY_SERVICE_URL}/api/v1/activities/${activityId}`;

    try {
      const response = await axios.get(url, {
        headers: {
          Authorization: authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`,
        },
        timeout: 5000,
      });

      const payload = response.data?.data;
      const activity = payload?.activity ?? payload;
      if (!activity || !activity.id) {
        throw new AppError("Activity not found in activity service", 404);
      }

      if (activity.status === "archived") {
        throw new AppError("Cannot use an archived activity for challenge participation", 400);
      }

      return activity;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (error.response) {
        if (error.response.status === 404) {
          throw new AppError("Activity not found or belongs to another tenant", 404);
        }
        if (error.response.status === 401 || error.response.status === 403) {
          throw new AppError("Not authorized to access this activity", 403);
        }
        throw new AppError(
          error.response.data?.message || "Failed to verify activity",
          error.response.status
        );
      }

      logger.error({
        message: `Activity Service is unavailable during verification: ${error.message}`,
      });
      throw new AppError("Activity Service unavailable", 503);
    }
  }
}
