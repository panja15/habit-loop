import crypto from "node:crypto";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

/**
 * EventPublisher interface and implementations.
 * Per specification:
 * 1. RabbitMQ topic exchange when configured and connected.
 * 2. LocalLogPublisher fallback (clearly documented as local dev adapter, not production broker).
 */
export class EventPublisher {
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

  async publish(event, options = {}) {
    // 1. If RabbitMQ is connected, publish to broker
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
        return { success: true, mode: "rabbitmq", eventId: event.eventId };
      } catch (err) {
        logger.error({
          correlationId: options.correlationId,
          message: `[EventPublisher] RabbitMQ publication error: ${err.message}`,
        });
        throw err;
      }
    }

    // 2. LocalLogPublisher Adapter (Local dev mode)
    logger.info({
      correlationId: options.correlationId,
      message: `[EventPublisher:LocalLogPublisher] ActivityLogged event dispatched (Local development mode - not production broker delivery): ${event.eventId}`,
      eventId: event.eventId,
      eventType: event.eventType,
      activityId: event.activityId,
      tenantId: event.tenantId,
      userId: event.userId,
      status: event.status,
    });

    return { success: true, mode: "local_log", eventId: event.eventId };
  }

  async close() {
    try {
      if (this.amqpChannel) {
        await this.amqpChannel.close();
      }
      if (this.amqpConnection) {
        await this.amqpConnection.close();
      }
    } catch (err) {
      // ignore on shutdown
    }
  }
}

export const eventPublisher = new EventPublisher();
