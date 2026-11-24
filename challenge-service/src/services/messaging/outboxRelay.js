import { OutboxEvent } from "../../models/index.js";
import { eventPublisher } from "./eventPublisher.js";
import { logger } from "../../utils/logger.js";
import { config } from "../../config/index.js";

export class OutboxRelay {
  constructor() {
    this.timer = null;
    this.isProcessing = false;
  }

  async processPendingEvents() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const pendingEvents = await OutboxEvent.findAll({
        where: { status: "pending" },
        order: [["createdAt", "ASC"]],
        limit: 50,
      });

      for (const event of pendingEvents) {
        try {
          const routingKey =
            event.eventType === "ChallengeJoined"
              ? "challenge.joined"
              : "challenge.event";

          await eventPublisher.publish(routingKey, {
            eventId: event.id,
            eventType: event.eventType,
            aggregateType: event.aggregateType,
            aggregateId: event.aggregateId,
            ...event.payload,
          });

          await event.update({
            status: "published",
            publishedAt: new Date(),
          });
        } catch (pubErr) {
          await event.update({
            retryCount: event.retryCount + 1,
            lastError: pubErr.message,
            status: event.retryCount >= 5 ? "failed" : "pending",
          });
        }
      }
    } catch (err) {
      logger.error({ message: `Outbox relay error: ${err.message}` });
    } finally {
      this.isProcessing = false;
    }
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(
      () => this.processPendingEvents(),
      config.OUTBOX_RELAY_INTERVAL_MS
    );
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const outboxRelay = new OutboxRelay();
