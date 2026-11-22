import { OutboxEvent } from "../models/index.js";
import { eventPublisher } from "./event-publisher.service.js";
import { logger } from "../utils/logger.js";

const MAX_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 5000;

class OutboxRelay {
  constructor() {
    this.timer = null;
    this.isProcessing = false;
    this.isRunning = false;
  }

  start(intervalMs = POLL_INTERVAL_MS) {
    if (this.isRunning) return;
    this.isRunning = true;
    this.timer = setInterval(() => this.processOutbox(), intervalMs);
    logger.info({
      message: `[OutboxRelay] Background outbox relay started (polling every ${intervalMs}ms)`,
    });
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    logger.info({ message: "[OutboxRelay] Background outbox relay stopped" });
  }

  async processOutbox() {
    if (this.isProcessing || !this.isRunning) return;
    this.isProcessing = true;

    try {
      const pendingEvents = await OutboxEvent.findAll({
        where: { status: "pending" },
        order: [["createdAt", "ASC"]],
        limit: 50,
      });

      for (const event of pendingEvents) {
        try {
          await eventPublisher.publish(event.payload);
          await event.update({
            status: "published",
            publishedAt: new Date(),
          });
        } catch (publishError) {
          const attempts = event.attempts + 1;
          const status = attempts >= MAX_ATTEMPTS ? "failed" : "pending";
          await event.update({
            attempts,
            status,
            lastError: publishError.message.slice(0, 500),
          });

          if (status === "failed") {
            logger.warn({
              message: `[OutboxRelay] Event ${event.id} marked as failed after ${MAX_ATTEMPTS} attempts`,
              eventId: event.id,
            });
          }
        }
      }
    } catch (error) {
      logger.error({
        message: `[OutboxRelay] Error polling outbox events: ${error.message}`,
      });
    } finally {
      this.isProcessing = false;
    }
  }
}

export const outboxRelay = new OutboxRelay();
