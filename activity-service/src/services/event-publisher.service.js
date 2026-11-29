import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

/**
 * RabbitMqPublisher implements the EventPublisher interface using publisher confirms.
 * Confirms are required before an outbox event can be marked published.
 */
export class RabbitMqPublisher {
  constructor(options = {}) {
    this.amqpUrl = options.amqpUrl || config.RABBITMQ_URL || "amqp://habitloop-rabbitmq:5672";
    this.exchangeName = options.exchangeName || config.EXCHANGE_NAME || "habitloop.events";
    this.connection = null;
    this.confirmChannel = null;
    this.isConnected = false;
    this.reconnectTimeout = null;
  }

  async connect() {
    try {
      const amqplib = await import("amqplib");
      this.connection = await amqplib.connect(this.amqpUrl, { timeout: 3000 });

      this.connection.on("error", (err) => {
        logger.error({
          message: `[RabbitMqPublisher] Connection error: ${err.message}`,
        });
        this.handleDisconnect();
      });

      this.connection.on("close", () => {
        this.handleDisconnect();
      });

      this.confirmChannel = await this.connection.createConfirmChannel();
      await this.confirmChannel.assertExchange(this.exchangeName, "topic", {
        durable: true,
      });

      this.isConnected = true;
      logger.info({
        message: `[RabbitMqPublisher] Connected with confirm channel to ${this.amqpUrl}, exchange: ${this.exchangeName}`,
      });
    } catch (err) {
      this.isConnected = false;
      logger.warn({
        message: `[RabbitMqPublisher] Failed to connect: ${err.message}. Operating in degraded mode; will retry...`,
      });
      this.scheduleReconnect();
    }
  }

  handleDisconnect() {
    this.isConnected = false;
    this.confirmChannel = null;
    this.connection = null;
    this.scheduleReconnect();
  }

  scheduleReconnect() {
    if (this.reconnectTimeout) return;
    this.reconnectTimeout = setTimeout(async () => {
      this.reconnectTimeout = null;
      await this.connect();
    }, 5000);
  }

  async publish(event, options = {}) {
    if (!this.isConnected || !this.confirmChannel) {
      throw new Error("RabbitMQ publisher is not connected or confirm channel unavailable");
    }

    const routingKey = options.routingKey || "activity.logged";
    const content = Buffer.from(JSON.stringify(event));

    return new Promise((resolve, reject) => {
      this.confirmChannel.publish(
        this.exchangeName,
        routingKey,
        content,
        {
          persistent: true,
          contentType: "application/json",
          headers: {
            "x-correlation-id": options.correlationId || null,
            schemaVersion: event.schemaVersion || "1.0",
          },
        },
        (err) => {
          if (err) {
            logger.error({
              correlationId: options.correlationId,
              message: `[RabbitMqPublisher] Publish nack/error: ${err.message}`,
              eventId: event.eventId,
            });
            return reject(err);
          }
          logger.info({
            correlationId: options.correlationId,
            message: `[RabbitMqPublisher] Event published and confirmed [${routingKey}]: ${event.eventId}`,
            eventId: event.eventId,
          });
          resolve({ success: true, mode: "rabbitmq", eventId: event.eventId });
        },
      );
    });
  }

  async close() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    try {
      if (this.confirmChannel) await this.confirmChannel.close();
      if (this.connection) await this.connection.close();
    } catch {
      // ignore on shutdown
    }
    this.isConnected = false;
  }
}

/**
 * LocalLogPublisher is the fallback adapter for local dev and testing.
 */
export class LocalLogPublisher {
  async connect() { }
  async close() { }

  async publish(event, options = {}) {
    logger.info({
      correlationId: options.correlationId,
      message: `[EventPublisher:LocalLogPublisher] ActivityLogged event dispatched (Local dev adapter): ${event.eventId}`,
      eventId: event.eventId,
      eventType: event.eventType,
      activityId: event.activityId,
      tenantId: event.tenantId,
      userId: event.userId,
      status: event.status,
    });
    return { success: true, mode: "local_log", eventId: event.eventId };
  }

}

export function createEventPublisher(mode = config.EVENT_PUBLISHER) {
  if (mode === "rabbitmq" && process.env.NODE_ENV !== "test") {
    const publisher = new RabbitMqPublisher();
    publisher.connect().catch(() => { });
    return publisher;
  }
  return new LocalLogPublisher();
}

export const eventPublisher = createEventPublisher();
