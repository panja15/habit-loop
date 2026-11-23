import crypto from "node:crypto";

/**
 * Mock partner webhook adapter.
 * Normalizes incoming mock partner payload into HabitLoop canonical event format.
 */
export const mockProvider = {
  name: "mock",

  normalize(rawPayload, integration) {
    const payload = rawPayload || {};

    const externalEventId = String(
      payload.eventId ||
        payload.id ||
        payload.externalEventId ||
        crypto.randomUUID(),
    );

    const externalAccountId = String(
      payload.externalAccountId ||
        payload.userId ||
        payload.accountId ||
        payload.athlete?.id ||
        "",
    );

    const eventType = String(
      payload.eventType || payload.type || "activity.completed",
    );

    const occurredAt =
      payload.occurredAt ||
      payload.timestamp ||
      payload.startDate ||
      new Date().toISOString();

    return {
      eventId: crypto.randomUUID(),
      tenantId: integration.tenantId,
      integrationId: integration.id,
      provider: "mock",
      externalEventId,
      externalAccountId,
      eventType,
      occurredAt,
      status: payload.status || "completed",
      payload,
      metadata: {
        provider: "mock",
        receivedAt: new Date().toISOString(),
      },
    };
  },
};
