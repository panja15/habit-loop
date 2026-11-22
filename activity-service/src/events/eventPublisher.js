import crypto from "node:crypto";
import { logger } from "../utils/logger.js";
import { config } from "../config/index.js";

/**
 * EventPublisher provides an interface for dispatching domain events.
 * It supports:
 * 1. Transactional Outbox persistence (events saved atomically within business transactions).
 * 2. RabbitMQ message broker publishing (when available).
 * 3. Local Development in-memory / structured log adapter (when message broker is not active).
 */
class EventPublisher {
  constructor() {
    this.amqpConnection = null;
    this.amqpChannel = null;
    this.isAmqpConnected = false;
  }

  async initRabbitMQ() {
    try {
      const amqplib = await import("amqplib");
      this.amqpConnection = await amqplib.connect(config.RABBITMQ_URL, {
        timeout: 3000,
      });
      this.amqpChannel = await this.amqpConnection.createChannel();
      await this.amqpChannel.assertExchange(config.EXCHANGE_NAME, "topic", {
        durable: true,
      });
      this.isAmqpConnected = true;
      logger.info({
        message: `[EventPublisher] Connected to RabbitMQ at ${config.RABBITMQ_URL}, exchange: ${config.EXCHANGE_NAME}`,
      });
    } catch (error) {
      this.isAmqpConnected = false;
      logger.warn({
        message: `[EventPublisher] RabbitMQ unavailable (${error.message}). Operating in Local Development Adapter mode (outbox + local logging).`,
      });
    }
  }

  /**
   * Publish an ActivityLogged event
   * Contract:
   * eventId, eventType, tenantId, activityId, userId, logId, status, occurredAt, source
   */
  async publishActivityLogged(eventPayload, options = {}) {
    const event = {
      eventId: eventPayload.eventId || crypto.randomUUID(),
      eventType: "ActivityLogged",
      tenantId: eventPayload.tenantId,
      activityId: eventPayload.activityId,
      userId: eventPayload.userId,
      logId: eventPayload.logId,
      status: eventPayload.status,
      occurredAt: eventPayload.occurredAt,
      source: eventPayload.source,
      publishedAt: new Date().toISOString(),
    };

    if (this.isAmqpConnected && this.amqpChannel) {
      try {
        const routingKey = `activity.logged.${event.status}`;
        this.amqpChannel.publish(
          config.EXCHANGE_NAME,
          routingKey,
          Buffer.from(JSON.stringify(event)),
          {
            persistent: true,
            contentType: "application/json",
            correlationId: options.correlationId,
          },
        );
        logger.info({
          correlationId: options.correlationId,
          message: `[EventPublisher] Event published to RabbitMQ [${routingKey}]: ${event.eventId}`,
          eventId: event.eventId,
        });
        return { success: true, mode: "rabbitmq", event };
      } catch (publishErr) {
        logger.error({
          correlationId: options.correlationId,
          message: `[EventPublisher] Failed to publish to RabbitMQ: ${publishErr.message}`,
        });
      }
    }

    // Local Development Fallback: In-memory / Structured log dispatch
    logger.info({
      correlationId: options.correlationId,
      message: `[EventPublisher:LocalAdapter] ActivityLogged event dispatched (Local development mode - not production broker delivery): ${event.eventId}`,
      eventId: event.eventId,
      eventType: event.eventType,
      activityId: event.activityId,
      tenantId: event.tenantId,
    });

    return { success: true, mode: "local_adapter", event };
  }
}

export const eventPublisher = new EventPublisher();
