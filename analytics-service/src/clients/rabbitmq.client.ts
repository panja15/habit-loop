import amqplib, { Channel, ChannelModel } from "amqplib";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";
import {
  analyticsRepository,
  ActivityLoggedPayload,
  ChallengeJoinedPayload,
} from "../repositories/analytics.repository.js";

export class RabbitMQConsumer {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  async connect(): Promise<void> {
    try {
      this.connection = await amqplib.connect(config.RABBITMQ_URL);
      this.channel = await this.connection.createChannel();

      logger.info({ message: "[RabbitMQ] Connected successfully" });

      // Handle close/error
      this.connection.on("close", () => {
        logger.warn({ message: "[RabbitMQ] Connection closed. Reconnecting in 5s..." });
        setTimeout(() => this.connect(), 5000);
      });

      this.connection.on("error", (err) => {
        logger.error({ message: "[RabbitMQ] Connection error", error: err.message });
      });

      await this.setupTopologies();
      await this.startConsuming();
    } catch (error: any) {
      logger.error({
        message: "[RabbitMQ] Failed to connect/setup queues. Retrying in 5s...",
        error: error.message,
      });
      setTimeout(() => this.connect(), 5000);
    }
  }

  private async setupTopologies(): Promise<void> {
    if (!this.channel) return;

    // 1. Assert main exchange and DLX exchange
    await this.channel.assertExchange(config.RABBITMQ_EXCHANGE, "topic", { durable: true });
    await this.channel.assertExchange(config.RABBITMQ_DLX_EXCHANGE, "topic", { durable: true });

    // 2. Assert DLQ and bind to DLX
    await this.channel.assertQueue(config.RABBITMQ_DLQ, { durable: true });
    await this.channel.bindQueue(config.RABBITMQ_DLQ, config.RABBITMQ_DLX_EXCHANGE, "#");

    // 3. Assert consumer queue with dead letter exchange configuration
    await this.channel.assertQueue(config.RABBITMQ_QUEUE, {
      durable: true,
      arguments: {
        "x-dead-letter-exchange": config.RABBITMQ_DLX_EXCHANGE,
        "x-dead-letter-routing-key": "analytics.dlq",
      },
    });

    // 4. Bind queue to events: activity.logged and challenge.joined
    await this.channel.bindQueue(config.RABBITMQ_QUEUE, config.RABBITMQ_EXCHANGE, "activity.logged");
    await this.channel.bindQueue(config.RABBITMQ_QUEUE, config.RABBITMQ_EXCHANGE, "challenge.joined");

    // Fair dispatch
    await this.channel.prefetch(10);
    logger.info({ message: `[RabbitMQ] Topologies verified and queue '${config.RABBITMQ_QUEUE}' bound.` });
  }

  private async startConsuming(): Promise<void> {
    if (!this.channel) return;

    await this.channel.consume(
      config.RABBITMQ_QUEUE,
      async (msg) => {
        if (!msg) return;

        const rawContent = msg.content.toString();
        const routingKey = msg.fields.routingKey;

        try {
          const event = JSON.parse(rawContent);
          logger.info({
            message: `[RabbitMQ] Received event: ${routingKey}`,
            eventId: event.eventId,
            eventType: event.eventType,
            tenantId: event.tenantId,
          });

          await this.processEvent(event);
          this.channel?.ack(msg);
        } catch (error: any) {
          logger.error({
            message: `[RabbitMQ] Error processing event from ${routingKey}`,
            error: error.message,
            content: rawContent,
          });

          // Check retry count / reject to DLQ
          const deathHeader = msg.properties.headers?.["x-death"];
          const retryCount = deathHeader ? deathHeader[0]?.count || 0 : 0;

          if (retryCount >= 3) {
            logger.error({
              message: `[RabbitMQ] Event failed after ${retryCount} retries. Routing to DLQ.`,
              routingKey,
            });
            this.channel?.nack(msg, false, false); // Sends to DLX
          } else {
            // Nack without requeue (DLX will catch it) or discard if unparseable
            this.channel?.nack(msg, false, false);
          }
        }
      },
      { noAck: false }
    );
  }

  private async processEvent(event: any): Promise<void> {
    if (!event.eventId || !event.tenantId || !event.eventType) {
      throw new Error("Invalid event: missing required event metadata (eventId, tenantId, eventType)");
    }

    // Idempotency check
    const isProcessed = await analyticsRepository.isEventProcessed(event.tenantId, event.eventId);
    if (isProcessed) {
      logger.info({
        message: `[RabbitMQ] Event ${event.eventId} already processed. Skipping idempotently.`,
      });
      return;
    }

    if (event.eventType === "ActivityLogged") {
      await analyticsRepository.recordActivityLogged(event as ActivityLoggedPayload);
    } else if (event.eventType === "ChallengeJoined") {
      await analyticsRepository.recordChallengeJoined(event as ChallengeJoinedPayload);
    } else {
      logger.warn({ message: `[RabbitMQ] Unhandled event type: ${event.eventType}` });
    }

    // Mark event processed
    await analyticsRepository.markEventProcessed(event.tenantId, event.eventId, event.eventType);
  }

  async close(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (e: any) {
      logger.error({ message: "[RabbitMQ] Error during close", error: e.message });
    }
  }
}

export const rabbitMQConsumer = new RabbitMQConsumer();
