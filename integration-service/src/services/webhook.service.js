import { sequelize, IntegrationLink, ReceivedEvent, OutboxEvent } from "../models/index.js";
import { getProviderAdapter } from "./providers/index.js";
import { logger } from "../utils/logger.js";

export class WebhookService {
  /**
   * Process an incoming webhook:
   * 1. Normalize payload using provider adapter
   * 2. Resolve link (externalAccountId + eventType)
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
      },
    });

    if (!link) {
      logger.info({
        message: `Webhook accepted but ignored (no matching link): provider=${provider}, externalAccount=${normalized.externalAccountId}, eventType=${normalized.eventType}`,
        integrationId: integration.id,
        externalAccountId: normalized.externalAccountId,
        eventType: normalized.eventType,
      });

      // Record as ignored event (orphan event does not fail the webhook)
      try {
        await ReceivedEvent.create({
          tenantId: integration.tenantId,
          integrationId: integration.id,
          externalEventId: normalized.externalEventId,
          eventType: normalized.eventType,
          status: "ignored",
          errorReason: "No matching link found for externalAccountId and eventType",
          receivedAt: new Date(),
        });
      } catch (err) {
        // If duplicate ignored event arrives, ignore error
      }

      return {
        received: true,
        ignored: true,
        reason: "No matching link found",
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
        message: `Webhook deduplicated: externalEventId=${normalized.externalEventId} already processed`,
        externalEventId: normalized.externalEventId,
        integrationId: integration.id,
        status: existing.status,
      });

      return {
        received: true,
        deduplicated: true,
      };
    }

    // 3. Atomic Storage of ReceivedEvent + OutboxEvent
    let receivedEvent;
    await sequelize.transaction(async (t) => {
      receivedEvent = await ReceivedEvent.create(
        {
          tenantId: integration.tenantId,
          integrationId: integration.id,
          externalEventId: normalized.externalEventId,
          eventType: normalized.eventType,
          status: "pending",
          receivedAt: new Date(),
        },
        { transaction: t },
      );

      await OutboxEvent.create(
        {
          eventType: "IntegrationEventReceived",
          aggregateType: "integration_event",
          aggregateId: receivedEvent.id,
          tenantId: integration.tenantId,
          payload: {
            ...normalized,
            linkId: link.id,
            activityId: link.activityId,
            userId: integration.userId,
            receivedEventId: receivedEvent.id,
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
      received: true,
      eventId: receivedEvent.id,
    };
  }
}

export const webhookService = new WebhookService();
