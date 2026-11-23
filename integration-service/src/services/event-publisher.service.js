import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

/**
 * EventPublisher for Integration Service.
 * Publishes IntegrationEventReceived events to RabbitMQ or local subscriber/logger.
 */
export class EventPublisher {
  constructor() {
    this.amqpConnection = null;
    this.amqpChannel = null;
    this.isAmqpConnected = false;
    this.localSubscriber = null;
  }

  /**
   * Register a local subscriber callback (e.g. Lambda processor in local/test mode).
   */
  registerSubscriber(fn) {
    this.localSubscriber = fn;
  }

  async initRabbitMQ() {
    try {
      const amqplib = await import("amqplib");
      this.amqpConnection = await amqplib.connect(
        config.RABBITMQ_URL || "amqp://localhost:5672",
        { timeout: 3000 },
      );
      this.amqpChannel = await this.amqpConnection.createChannel();
      await this.amqpChannel.assertExchange(
        config.EXCHANGE_NAME || "habitloop.events",
        "topic",
        { durable: true },
      );
      this.isAmqpConnected = true;
      logger.info({
        message: `[EventPublisher] Connected to RabbitMQ, exchange: ${config.EXCHANGE_NAME || "habitloop.events"}`,
      });
    } catch (error) {
      this.isAmqpConnected = false;
      logger.warn({
        message: `[EventPublisher] RabbitMQ unavailable (${error.message}). Operating in Local Development Adapter mode.`,
      });
    }
  }

  async publish(event, options = {}) {
    // 1. If RabbitMQ is connected, publish to broker
    if (this.isAmqpConnected && this.amqpChannel) {
      try {
        const routingKey = `integration.event.${event.eventType || "received"}`;
        this.amqpChannel.publish(
          config.EXCHANGE_NAME || "habitloop.events",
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

    // 2. If a local subscriber is registered (e.g. processor lambda), invoke it
    if (this.localSubscriber) {
      try {
        await this.localSubscriber(event);
      } catch (subErr) {
        logger.error({
          message: `[EventPublisher:LocalSubscriber] Error in local subscriber: ${subErr.message}`,
          error: subErr,
        });
        throw subErr;
      }
    }

    // 3. LocalLog fallback
    logger.info({
      correlationId: options.correlationId,
      message: `[EventPublisher:LocalLogPublisher] IntegrationEventReceived dispatched (Local adapter): ${event.eventId || event.externalEventId}`,
      eventId: event.eventId,
      eventType: event.eventType,
      integrationId: event.integrationId,
      tenantId: event.tenantId,
    });

    return { success: true, mode: "local", eventId: event.eventId };
  }

  async close() {
    try {
      if (this.amqpChannel) await this.amqpChannel.close();
      if (this.amqpConnection) await this.amqpConnection.close();
    } catch {
      // ignore on shutdown
    }
  }
}

export const eventPublisher = new EventPublisher();
