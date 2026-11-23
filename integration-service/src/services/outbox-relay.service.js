import { OutboxEvent, ReceivedEvent } from "../models/index.js";
import { eventPublisher } from "./event-publisher.service.js";
import { logger } from "../utils/logger.js";

const MAX_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 5000;

export class OutboxRelay {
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

  /**
   * Process pending outbox events and publish them.
   * Can be invoked manually during tests.
   */
  async processOutbox() {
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
          await eventPublisher.publish(event.payload);

          await event.update({
            status: "published",
            publishedAt: new Date(),
          });

          // Mark corresponding received_event as published
          const eventId = event.payload?.eventId || event.aggregateId;
          if (eventId) {
            await ReceivedEvent.update(
              { status: "published", publishedAt: new Date() },
              { where: { id: eventId } },
            ).catch(() => {});
          }
        } catch (publishError) {
          const attempts = (event.attempts || 0) + 1;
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

            const eventId = event.payload?.eventId || event.aggregateId;
            if (eventId) {
              await ReceivedEvent.update(
                {
                  status: "publish_failed",
                  failureReason: publishError.message.slice(0, 500),
                },
                { where: { id: eventId } },
              ).catch(() => {});
            }
          }
        }
      }
    } catch (error) {
      logger.error({
        message: `[OutboxRelay] Error polling outbox events: ${error.message}`,
        error,
      });
    } finally {
      this.isProcessing = false;
    }
  }
}

export const outboxRelay = new OutboxRelay();
