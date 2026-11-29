import amqplib from "amqplib";
import { Op } from "sequelize";
import { config } from "../../config/index.js";
import { sequelize, Challenge, Participation, ProcessedEvent } from "../../models/index.js";
import { buildLogMeta, logger } from "../../utils/logger.js";

export class ActivityConsumer {
  constructor() {
    this.connection = null;
    this.channel = null;
    this.isConnecting = false;
  }

  async connectAndConsume() {
    if (!config.EVENT_CONSUMER_ENABLED) {
      logger.info({ ...buildLogMeta, message: "Activity consumer disabled by config" });
      return;
    }

    try {
      this.connection = await amqplib.connect(config.RABBITMQ_URL);
      this.channel = await this.connection.createChannel();

      this.connection.on("error", (err) => {
        logger.error({ ...buildLogMeta, message: `RabbitMQ consumer connection error: ${err.message}` });
      });

      // 1. Declare Main Topic Exchange and DLX
      await this.channel.assertExchange(config.EXCHANGE_NAME, "topic", { durable: true });
      await this.channel.assertExchange(config.DEAD_LETTER_EXCHANGE, "topic", { durable: true });

      // 2. Declare DLQ and bind to DLX
      await this.channel.assertQueue(config.DEAD_LETTER_QUEUE, { durable: true });
      await this.channel.bindQueue(
        config.DEAD_LETTER_QUEUE,
        config.DEAD_LETTER_EXCHANGE,
        "#"
      );

      // 3. Declare Main Queue with DLX configuration
      await this.channel.assertQueue(config.QUEUE_NAME, {
        durable: true,
        arguments: {
          "x-dead-letter-exchange": config.DEAD_LETTER_EXCHANGE,
          "x-dead-letter-routing-key": "challenge-service.activity-logged.dead",
        },
      });

      // 4. Bind queue to topic exchange for activity.logged events
      await this.channel.bindQueue(
        config.QUEUE_NAME,
        config.EXCHANGE_NAME,
        "activity.logged"
      );

      await this.channel.prefetch(10);

      this.channel.consume(config.QUEUE_NAME, async (msg) => {
        if (!msg) return;

        try {
          const content = JSON.parse(msg.content.toString());
          await ActivityConsumer.processActivityLoggedEvent(content);
          this.channel.ack(msg);
        } catch (err) {
          logger.error({
            ...buildLogMeta,
            message: `Failed to process message from ${config.QUEUE_NAME}: ${err.message}`,
          });
          // Reject without requeue -> routes to DLX
          this.channel.nack(msg, false, false);
        }
      });

      logger.info({
        ...buildLogMeta,
        message: `ActivityConsumer listening on queue ${config.QUEUE_NAME}`,
      });
    } catch (err) {
      logger.error({
        ...buildLogMeta,
        message: `Failed to initialize ActivityConsumer: ${err.message}`,
      });
    }
  }

  static async processActivityLoggedEvent(event) {
    const { eventId, eventType, tenantId, activityId, userId, status, occurredAt } = event;

    if (eventType !== "ActivityLogged" || status !== "completed") {
      // Missed activities or non-matching event types are not counted toward challenge completion
      return;
    }

    const t = await sequelize.transaction();

    try {
      // 1. Atomic Idempotency Check
      const existing = await ProcessedEvent.findByPk(eventId, { transaction: t });
      if (existing) {
        await t.commit();
        logger.info({ ...buildLogMeta, message: `Event ${eventId} already processed, skipping` });
        return;
      }

      await ProcessedEvent.create(
        {
          eventId,
          eventType,
          processedAt: new Date(),
        },
        { transaction: t }
      );

      // 2. Find all active participations for this user and activityId
      const participations = await Participation.findAll({
        where: {
          userId,
          activityId,
          status: "active",
        },
        include: [
          {
            model: Challenge,
            as: "challenge",
            required: true,
          },
        ],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      for (const p of participations) {
        const challenge = p.challenge;
        if (!challenge || challenge.status !== "active") continue;

        // Date window check evaluated in challenge timezone
        const eventDate = new Date(occurredAt);
        const challengeStart = new Date(`${challenge.startDate}T00:00:00Z`);
        const challengeEnd = new Date(`${challenge.endDate}T23:59:59.999Z`);

        if (eventDate >= challengeStart && eventDate <= challengeEnd) {
          const newCount = p.progressCount + 1;
          const isCompleted = newCount >= challenge.targetCount;

          await p.update(
            {
              progressCount: newCount,
              status: isCompleted ? "completed" : "active",
              completedAt: isCompleted ? new Date() : null,
            },
            { transaction: t }
          );

          logger.info({
            ...buildLogMeta,
            message: `Participation ${p.id} progress updated to ${newCount}/${challenge.targetCount}`,
          });
        }
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  async close() {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch (_) { }
  }
}

export const activityConsumer = new ActivityConsumer();
