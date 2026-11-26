import amqplib, {
  type Channel,
  type ChannelModel,
  type ConsumeMessage,
} from "amqplib";
import { QueryTypes, UniqueConstraintError } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { config } from "../../config/index.js";
import { sequelize, ProcessedEvent } from "../../models/index.js";
import { qualifiedTable } from "../../repositories/recommendation.repository.js";
import { activityLoggedEventSchema } from "../../schema/recommendation.schema.js";
import { logger } from "../../utils/logger.js";

const CONSUMER_NAME = "recommendation-service.activity-logged";

export type ConsumeOutcome = "processed" | "duplicate" | "malformed";

export async function processActivityLoggedPayload(
  rawPayload: string,
  correlationId?: string | null,
): Promise<ConsumeOutcome> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawPayload);
  } catch {
    logger.warn({
      correlationId: correlationId ?? null,
      message: "[ActivityConsumer] Malformed JSON payload rejected to DLQ",
    });
    return "malformed";
  }

  const validation = activityLoggedEventSchema.safeParse(parsedJson);
  if (!validation.success) {
    logger.warn({
      correlationId: correlationId ?? null,
      message: `[ActivityConsumer] Event failed schema validation: ${validation.error.issues
        .map((i) => i.path.join("."))
        .join(", ")}`,
    });
    return "malformed";
  }

  const event = validation.data;
  const now = new Date();
  const occurredAt = new Date(event.occurredAt);
  const stateTable = qualifiedTable("recommendation_states");

  const outcome = await sequelize.transaction<ConsumeOutcome>(async (transaction) => {
    try {
      await ProcessedEvent.create(
        {
          eventId: event.eventId,
          consumer: CONSUMER_NAME,
          processedAt: now,
        },
        { transaction },
      );
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        return "duplicate";
      }
      throw err;
    }

    await sequelize.query(
      `INSERT INTO ${stateTable}
        (id, tenant_id, user_id, activity_id, events_since_generation, last_event_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, $6, $6)
       ON CONFLICT (tenant_id, user_id, activity_id)
       DO UPDATE SET
         events_since_generation = ${stateTable}.events_since_generation + 1,
         last_event_at = CASE
           WHEN ${stateTable}.last_event_at IS NULL THEN EXCLUDED.last_event_at
           ELSE GREATEST(${stateTable}.last_event_at, EXCLUDED.last_event_at)
         END,
         updated_at = $6`,
      {
        bind: [
          uuidv4(),
          event.tenantId,
          event.userId,
          event.activityId,
          occurredAt,
          now,
        ],
        type: QueryTypes.INSERT,
        transaction,
      },
    );

    return "processed";
  });

  logger.info({
    correlationId: correlationId ?? null,
    tenantId: event.tenantId,
    userId: event.userId,
    eventId: event.eventId,
    message:
      outcome === "duplicate"
        ? `[ActivityConsumer] Duplicate ActivityLogged skipped: ${event.eventId}`
        : `[ActivityConsumer] Processed ActivityLogged for activity ${event.activityId}`,
  });

  return outcome;
}

export class ActivityLoggedConsumer {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private consumerTag: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopping = false;
  private connected = false;
  private readonly inFlight = new Set<Promise<void>>();
  private readonly failureAttempts = new Map<string, number>();

  getStatus(): "up" | "down" {
    return this.connected ? "up" : "down";
  }

  async connect(): Promise<void> {
    if (this.stopping) return;
    try {
      const conn = await amqplib.connect(config.RABBITMQ_URL, { timeout: 3000 });
      const ch = await conn.createChannel();

      this.connection = conn;
      this.channel = ch;
      this.connected = true;

      conn.on("close", () => {
        this.connected = false;
        this.channel = null;
        this.connection = null;
        this.consumerTag = null;
        if (!this.stopping) {
          logger.warn({
            message: "[ActivityConsumer] RabbitMQ connection closed; scheduling reconnect...",
          });
          this.scheduleReconnect();
        }
      });

      conn.on("error", (err: Error) => {
        this.connected = false;
        logger.error({
          message: `[ActivityConsumer] RabbitMQ connection error: ${err.message}`,
        });
      });

      await this.setupTopology(ch);
      await this.startConsuming(ch);

      logger.info({
        message: `[ActivityConsumer] Connected and consuming queue '${config.RABBITMQ_QUEUE}'`,
      });
    } catch (err) {
      this.connected = false;
      logger.warn({
        message: `[ActivityConsumer] Failed to connect to RabbitMQ; retrying in 5s: ${err instanceof Error ? err.message : String(err)}`,
      });
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.stopping || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 5000);
  }

  private async setupTopology(ch: Channel): Promise<void> {
    await ch.assertExchange(config.RABBITMQ_EXCHANGE, "topic", { durable: true });
    await ch.assertExchange(config.RABBITMQ_DLX_EXCHANGE, "topic", { durable: true });

    await ch.assertQueue(config.RABBITMQ_DLQ, { durable: true });
    await ch.bindQueue(
      config.RABBITMQ_DLQ,
      config.RABBITMQ_DLX_EXCHANGE,
      config.RABBITMQ_DLQ,
    );

    await ch.assertQueue(config.RABBITMQ_QUEUE, {
      durable: true,
      arguments: {
        "x-dead-letter-exchange": config.RABBITMQ_DLX_EXCHANGE,
        "x-dead-letter-routing-key": config.RABBITMQ_DLQ,
      },
    });
    await ch.bindQueue(
      config.RABBITMQ_QUEUE,
      config.RABBITMQ_EXCHANGE,
      "activity.logged",
    );

    await ch.prefetch(config.RABBITMQ_PREFETCH);
  }

  private async startConsuming(ch: Channel): Promise<void> {
    const started = await ch.consume(
      config.RABBITMQ_QUEUE,
      (msg) => {
        if (!msg) return;
        const job = this.handleMessage(ch, msg);
        this.inFlight.add(job);
        void job.finally(() => {
          this.inFlight.delete(job);
        });
      },
      { noAck: false },
    );
    this.consumerTag = started.consumerTag;
  }

  async handleMessage(
    ch: Pick<Channel, "ack" | "nack" | "reject">,
    msg: ConsumeMessage,
    processor: (raw: string, corr?: string | null) => Promise<ConsumeOutcome> = processActivityLoggedPayload,
  ): Promise<void> {
    const rawContent = msg.content.toString("utf8");
    const headerCorr = msg.properties.headers?.["x-correlation-id"];
    const correlationId = typeof headerCorr === "string" ? headerCorr : null;
    const messageKey =
      msg.properties.messageId ??
      `${msg.fields.routingKey}:${rawContent.slice(0, 80)}`;

    try {
      const outcome = await processor(rawContent, correlationId);
      if (outcome === "malformed") {
        ch.reject(msg, false);
        return;
      }
      this.failureAttempts.delete(messageKey);
      ch.ack(msg);
    } catch (err) {
      const prevAttempts = this.failureAttempts.get(messageKey) ?? 0;
      const attempt = prevAttempts + 1;
      this.failureAttempts.set(messageKey, attempt);

      logger.error({
        correlationId,
        message: `[ActivityConsumer] Transient failure on attempt ${attempt}/${config.RABBITMQ_MAX_RETRIES}: ${err instanceof Error ? err.message : String(err)}`,
      });

      if (attempt < config.RABBITMQ_MAX_RETRIES) {
        ch.nack(msg, false, true);
      } else {
        this.failureAttempts.delete(messageKey);
        ch.nack(msg, false, false);
      }
    }
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.connected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      if (this.channel && this.consumerTag) {
        await this.channel.cancel(this.consumerTag);
        this.consumerTag = null;
      }
      if (this.inFlight.size > 0) {
        await Promise.allSettled([...this.inFlight]);
      }
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }
      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }
    } catch (err) {
      logger.error({
        message: "[ActivityConsumer] Error during graceful shutdown",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export const activityConsumer = new ActivityLoggedConsumer();
