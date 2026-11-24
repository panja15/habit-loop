import amqplib from "amqplib";
import { config } from "../../config/index.js";
import { logger } from "../../utils/logger.js";

class RabbitMqPublisher {
  constructor() {
    this.connection = null;
    this.channel = null;
    this.isConnecting = false;
  }

  async connect() {
    if (this.channel) return;
    if (this.isConnecting) return;
    this.isConnecting = true;

    try {
      this.connection = await amqplib.connect(config.RABBITMQ_URL);
      this.channel = await this.connection.createConfirmChannel();

      this.connection.on("error", (err) => {
        logger.error({ message: `RabbitMQ connection error: ${err.message}` });
        this.channel = null;
        this.connection = null;
      });

      this.connection.on("close", () => {
        logger.warn({ message: "RabbitMQ connection closed. Reconnecting..." });
        this.channel = null;
        this.connection = null;
      });

      // Declare topic exchange
      await this.channel.assertExchange(config.EXCHANGE_NAME, "topic", {
        durable: true,
      });

      logger.info({
        message: `RabbitMQ Publisher connected to exchange ${config.EXCHANGE_NAME}`,
      });
    } catch (err) {
      logger.error({ message: `Failed to connect to RabbitMQ: ${err.message}` });
      this.channel = null;
      this.connection = null;
    } finally {
      this.isConnecting = false;
    }
  }

  async publish(routingKey, message) {
    if (!this.channel) {
      await this.connect();
    }

    if (!this.channel) {
      // Local dev fallback if RabbitMQ is unavailable
      logger.info({
        message: `[EventPublisher:LocalFallback] Event dispatched: ${routingKey}`,
        event: message,
      });
      return true;
    }

    return new Promise((resolve, reject) => {
      const content = Buffer.from(JSON.stringify(message));
      this.channel.publish(
        config.EXCHANGE_NAME,
        routingKey,
        content,
        {
          persistent: true,
          contentType: "application/json",
          messageId: message.eventId,
          timestamp: Date.now(),
        },
        (err) => {
          if (err) {
            logger.error({
              message: `Failed to publish message ${message.eventId}: ${err.message}`,
            });
            return reject(err);
          }
          resolve(true);
        }
      );
    });
  }

  async close() {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch (_) {}
  }
}

export const eventPublisher = new RabbitMqPublisher();
