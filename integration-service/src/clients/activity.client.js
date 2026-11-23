import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";

/**
 * Verify that an activity exists and belongs to the given tenant.
 * Uses the caller's JWT token.
 */
export async function verifyActivity({ activityId, tenantId, authToken }) {
  const base = config.ACTIVITY_SERVICE_URL.replace(/\/+$/, "");
  const urls = [
    `${base}/api/v1/activity-service/${activityId}`,
    `${base}/api/v1/activities/${activityId}`,
  ];

  let lastError = null;

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
      });

      if (response.status === 404) {
        throw new AppError(
          "Activity not found in current tenant",
          404,
          "ACTIVITY_NOT_FOUND",
        );
      }

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new AppError(
          errorBody.message || `Activity Service error: ${response.status}`,
          response.status,
          errorBody.errorCode || "ACTIVITY_SERVICE_ERROR",
        );
      }

      const body = await response.json();
      const activityData = body.data || body;

      if (activityData.tenantId && activityData.tenantId !== tenantId) {
        throw new AppError(
          "Activity not found in current tenant",
          404,
          "ACTIVITY_NOT_FOUND",
        );
      }

      return activityData;
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      lastError = err;
    }
  }

  logger.error({
    message: `Failed to reach Activity Service: ${lastError?.message}`,
    error: lastError,
  });

  throw new AppError(
    "Activity Service is currently unavailable",
    503,
    "SERVICE_UNAVAILABLE",
  );
}

/**
 * Post an activity log record via the internal Activity Service endpoint.
 * Authenticated with the internal service token.
 */
export async function postInternalActivityLog({
  tenantId,
  userId,
  activityId,
  status,
  occurredAt,
  externalEventId,
  notes,
  source = "integration",
}) {
  const base = config.ACTIVITY_SERVICE_URL.replace(/\/+$/, "");
  const url = `${base}/internal/v1/activity-logs`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "x-service-token": config.ACTIVITY_INTERNAL_SERVICE_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenantId,
        userId,
        activityId,
        status,
        occurredAt,
        source,
        externalEventId,
        notes,
      }),
    });

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new AppError(
        body.message || `Activity Service internal log error: ${response.status}`,
        response.status,
        body.errorCode || "ACTIVITY_SERVICE_ERROR",
      );
    }

    return body;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    logger.error({
      message: `Failed to post internal activity log to ${url}: ${err.message}`,
      error: err,
    });
    throw new AppError(
      "Activity Service is currently unavailable",
      503,
      "SERVICE_UNAVAILABLE",
    );
  }
}
