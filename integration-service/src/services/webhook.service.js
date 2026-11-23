import { sequelize, IntegrationLink, ReceivedEvent, OutboxEvent } from "../models/index.js";
import { getProviderAdapter } from "./providers/index.js";
import { logger } from "../utils/logger.js";

export class WebhookService {
  /**
   * Process an incoming partner webhook:
   * 1. Normalize payload using provider adapter into canonical event
   * 2. Resolve matching integration link (externalAccountId + eventType)
   * 3. Idempotently deduplicate (tenantId + integrationId + externalEventId)
   * 4. Record ReceivedEvent and OutboxEvent atomically in transaction
   */
  async ingestWebhook({ provider, integration, rawPayload }) {
    const adapter = getProviderAdapter(provider);
    const normalized = adapter.normalize(rawPayload, integration);

    // 1. Resolve matching link
    const link = await IntegrationLink.findOne({
      where: {
        integrationId: integration.id,
        externalAccountId: normalized.externalAccountId,
        eventType: normalized.eventType,
        status: "active",
      },
    });

    if (!link) {
      logger.info({
        message: `Webhook rejected (no matching active link): provider=${provider}, externalAccount=${normalized.externalAccountId}, eventType=${normalized.eventType}`,
        integrationId: integration.id,
        externalAccountId: normalized.externalAccountId,
        eventType: normalized.eventType,
      });

      // Record as rejected event per spec
      let unlinkedEvent = null;
      try {
        unlinkedEvent = await ReceivedEvent.create({
          tenantId: integration.tenantId,
          integrationId: integration.id,
          provider: integration.provider || provider,
          externalEventId: normalized.externalEventId,
          rawPayload,
          normalizedPayload: normalized,
          status: "rejected",
          failureReason: "no_integration_link",
          receivedAt: new Date(),
        });
      } catch (err) {
        // If duplicate unlinked event arrives, lookup existing
        unlinkedEvent = await ReceivedEvent.findOne({
          where: {
            tenantId: integration.tenantId,
            integrationId: integration.id,
            externalEventId: normalized.externalEventId,
          },
        });
      }

      return {
        success: false,
        received: true,
        rejected: true,
        reason: "no_integration_link",
        eventId: unlinkedEvent?.id,
      };
    }

    // 2. Idempotent Deduplication Check
    const existing = await ReceivedEvent.findOne({
      where: {
        tenantId: integration.tenantId,
        integrationId: integration.id,
        externalEventId: normalized.externalEventId,
      },
    });

    if (existing) {
      logger.info({
        message: `Webhook deduplicated: externalEventId=${normalized.externalEventId} already recorded`,
        externalEventId: normalized.externalEventId,
        integrationId: integration.id,
        status: existing.status,
      });

      return {
        success: true,
        received: true,
        deduplicated: true,
        eventId: existing.id,
      };
    }

    // 3. Atomic Storage of ReceivedEvent + OutboxEvent in single transaction
    let receivedEvent;
    await sequelize.transaction(async (t) => {
      receivedEvent = await ReceivedEvent.create(
        {
          tenantId: integration.tenantId,
          integrationId: integration.id,
          provider: integration.provider || provider,
          externalEventId: normalized.externalEventId,
          rawPayload,
          normalizedPayload: normalized,
          status: "received",
          receivedAt: new Date(),
        },
        { transaction: t },
      );

      await OutboxEvent.create(
        {
          id: receivedEvent.id, // Outbox event ID matches received event ID
          eventType: "IntegrationEventReceived",
          aggregateType: "integration_event",
          aggregateId: receivedEvent.id,
          tenantId: integration.tenantId,
          payload: {
            eventId: receivedEvent.id,
            eventType: "IntegrationEventReceived",
            schemaVersion: "1.0",
            tenantId: integration.tenantId,
            integrationId: integration.id,
            provider: integration.provider || provider,
            externalEventId: normalized.externalEventId,
            userId: link.userId || integration.userId,
            activityId: link.activityId,
            status: normalized.status || "completed",
            occurredAt: normalized.occurredAt,
            notes: normalized.notes || `Imported via ${provider} integration`,
            receivedAt: receivedEvent.receivedAt,
          },
          status: "pending",
        },
        { transaction: t },
      );
    });

    logger.info({
      message: `Webhook ingested and outbox event created: ${receivedEvent.id}`,
      receivedEventId: receivedEvent.id,
      integrationId: integration.id,
    });

    return {
      success: true,
      received: true,
      eventId: receivedEvent.id,
    };
  }
}

export const webhookService = new WebhookService();
