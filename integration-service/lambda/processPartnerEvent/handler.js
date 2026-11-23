import { createStateStore } from "./stateStore.js";
import { recordPartnerActivityLog } from "./activityClient.js";

const defaultStateStore = createStateStore();

/**
 * Self-contained partner event processor ("The Lambda").
 * Handles IntegrationEventReceived messages:
 * 1. Checks idempotency / leases state in ProcessingStateStore
 * 2. Calls Activity Service POST /internal/v1/activity-logs
 * 3. Updates state in ProcessingStateStore
 */
export async function processPartnerEvent(event, context = {}) {
  const store = context.stateStore || defaultStateStore;
  const activityServiceUrl =
    context.activityServiceUrl ||
    process.env.ACTIVITY_SERVICE_URL ||
    "http://localhost:3002";
  const internalToken =
    context.internalToken ||
    process.env.ACTIVITY_INTERNAL_SERVICE_TOKEN ||
    "dev_internal_service_token_secret";

  const eventId =
    event.eventId || event.id || event.externalEventId;

  if (!eventId) {
    return {
      success: false,
      processed: false,
      reason: "MISSING_EVENT_ID",
    };
  }

  // 1. Acquire lease / check idempotency
  const lease = await store.acquireLease(eventId, 120);
  if (!lease.acquired) {
    return {
      success: true,
      processed: false,
      reason: lease.reason,
    };
  }

  // 2. Call Activity Service internal endpoint
  try {
    const logResult = await recordPartnerActivityLog({
      activityServiceUrl,
      internalToken,
      tenantId: event.tenantId,
      userId: event.userId,
      activityId: event.activityId,
      status: event.status || "completed",
      occurredAt: event.occurredAt,
      source: "integration",
      externalEventId: event.externalEventId || eventId,
      notes: `Imported via ${event.provider || "partner"} integration (${event.eventType || "activity.completed"})`,
    });

    // 3. Mark completed in state store
    await store.markCompleted(eventId, {
      logId: logResult.data?.id,
      completedAt: new Date().toISOString(),
    });

    return {
      success: true,
      processed: true,
      eventId,
      logResult,
    };
  } catch (err) {
    // If client error (4xx), mark failed permanently so it doesn't loop forever
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
      await store.markFailed(eventId, err.message);
      return {
        success: false,
        processed: false,
        error: err.message,
        statusCode: err.statusCode,
      };
    }

    // Server error / network error: throw to allow retry by message broker
    throw err;
  }
}
