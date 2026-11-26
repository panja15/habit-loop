import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import amqplib from "amqplib";
import request from "supertest";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { config } from "../src/config/index.js";
import {
  sequelize,
  syncDB,
  RecommendationState,
  ProcessedEvent,
} from "../src/models/index.js";
import {
  ActivityLoggedConsumer,
  processActivityLoggedPayload,
} from "../src/services/messaging/activityConsumer.js";
import { app } from "../src/app.js";

function makeMessage(contentObj: unknown): amqplib.ConsumeMessage {
  return {
    content: Buffer.from(
      typeof contentObj === "string" ? contentObj : JSON.stringify(contentObj),
    ),
    fields: {
      consumerTag: "test-consumer",
      deliveryTag: 1,
      redelivered: false,
      exchange: config.RABBITMQ_EXCHANGE,
      routingKey: "activity.logged",
    },
    properties: {
      contentType: "application/json",
      contentEncoding: undefined,
      headers: { "x-correlation-id": "corr-consumer-test" },
      deliveryMode: 2,
      priority: undefined,
      correlationId: undefined,
      replyTo: undefined,
      expiration: undefined,
      messageId: uuidv4(),
      timestamp: undefined,
      type: undefined,
      userId: undefined,
      appId: undefined,
      clusterId: undefined,
    },
  };
}

describe("Phase 4: ActivityLogged Consumer, Staleness, DLQ & Real RabbitMQ", () => {
  const tenantId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";
  const activityId = "33333333-3333-4333-8333-333333333333";

  beforeAll(async () => {
    await sequelize.authenticate();
    await syncDB({ force: true });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  beforeEach(async () => {
    await RecommendationState.destroy({ where: {}, truncate: true });
    await ProcessedEvent.destroy({ where: {}, truncate: true });
  });

  it("increments eventsSinceGeneration once per eventId across duplicate and concurrent deliveries", async () => {
    const eventId = uuidv4();
    const payload = JSON.stringify({
      eventId,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId,
      userId,
      activityId,
      logId: uuidv4(),
      status: "completed",
      occurredAt: "2026-11-26T08:00:00.000Z",
      source: "manual",
    });

    const [o1, o2, o3] = await Promise.all([
      processActivityLoggedPayload(payload, "corr-1"),
      processActivityLoggedPayload(payload, "corr-1"),
      processActivityLoggedPayload(payload, "corr-1"),
    ]);

    const outcomes = [o1, o2, o3].sort();
    expect(outcomes).toEqual(["duplicate", "duplicate", "processed"]);

    const state = await RecommendationState.findOne({
      where: { tenantId, userId, activityId },
    });
    expect(state?.eventsSinceGeneration).toBe(1);
    expect(await ProcessedEvent.count({ where: { eventId } })).toBe(1);

    // 4 more distinct events bring count to threshold (5) -> GET /recommendations reports stale=true
    await RecommendationState.update(
      { lastGeneratedAt: new Date() },
      { where: { tenantId, userId, activityId } },
    );
    for (let i = 0; i < 4; i += 1) {
      await processActivityLoggedPayload(
        JSON.stringify({
          eventId: uuidv4(),
          eventType: "ActivityLogged",
          schemaVersion: "1.0",
          tenantId,
          userId,
          activityId,
          logId: uuidv4(),
          status: "completed",
          occurredAt: "2026-11-26T09:00:00.000Z",
          source: "manual",
        }),
      );
    }

    const token = jwt.sign(
      { sub: userId, tenantId, role: "member" },
      config.JWT_ACCESS_SECRET,
    );
    const listRes = await request(app)
      .get("/api/v1/recommendations")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta.stale).toBe(true);
  });

  it("rejects malformed messages without requeue and retries transient DB errors before dead-lettering", async () => {
    const consumer = new ActivityLoggedConsumer();
    const ack = vi.fn();
    const nack = vi.fn();
    const reject = vi.fn();
    const fakeChannel = { ack, nack, reject };

    await consumer.handleMessage(fakeChannel, makeMessage("{not-json"));
    expect(reject).toHaveBeenCalledTimes(1);
    expect(reject.mock.calls[0]?.[1]).toBe(false);
    expect(ack).not.toHaveBeenCalled();

    await consumer.handleMessage(fakeChannel, makeMessage({ eventType: "Wrong" }));
    expect(reject).toHaveBeenCalledTimes(2);
    expect(ack).not.toHaveBeenCalled();

    // Transient error retried up to RABBITMQ_MAX_RETRIES (3) then dead-lettered
    const msg = makeMessage({ eventId: uuidv4() });
    const failingProcessor = async (): Promise<"processed"> => {
      throw new Error("Simulated transient DB timeout");
    };

    await consumer.handleMessage(fakeChannel, msg, failingProcessor);
    await consumer.handleMessage(fakeChannel, msg, failingProcessor);
    await consumer.handleMessage(fakeChannel, msg, failingProcessor);

    expect(ack).not.toHaveBeenCalled();
    expect(nack).toHaveBeenCalledTimes(3);
    expect(nack.mock.calls[0]?.[2]).toBe(true); // attempt 1 requeued
    expect(nack.mock.calls[1]?.[2]).toBe(true); // attempt 2 requeued
    expect(nack.mock.calls[2]?.[2]).toBe(false); // attempt 3 dead-lettered
  });

  it("connects to real RabbitMQ, consumes ActivityLogged idempotently into PostgreSQL, and closes gracefully", async () => {
    const consumer = new ActivityLoggedConsumer();
    await consumer.connect();
    expect(consumer.getStatus()).toBe("up");

    const pubConn = await amqplib.connect(config.RABBITMQ_URL);
    const pubCh = await pubConn.createConfirmChannel();

    const eventId = uuidv4();
    const event = {
      eventId,
      eventType: "ActivityLogged",
      schemaVersion: "1.0",
      tenantId,
      userId,
      activityId,
      logId: uuidv4(),
      status: "completed",
      occurredAt: "2026-11-26T10:15:00.000Z",
      source: "manual",
    };

    pubCh.publish(
      config.RABBITMQ_EXCHANGE,
      "activity.logged",
      Buffer.from(JSON.stringify(event)),
      { persistent: true, contentType: "application/json", messageId: eventId },
    );
    await pubCh.waitForConfirms();

    // Wait up to 3s for async consumption into PostgreSQL
    let state: RecommendationState | null = null;
    for (let i = 0; i < 30; i += 1) {
      state = await RecommendationState.findOne({
        where: { tenantId, userId, activityId },
      });
      if (state) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    expect(state).not.toBeNull();
    expect(state?.eventsSinceGeneration).toBe(1);

    // Clean up test queues & connections
    await consumer.stop();
    expect(consumer.getStatus()).toBe("down");
    await pubCh.deleteQueue(config.RABBITMQ_QUEUE).catch(() => undefined);
    await pubCh.deleteQueue(config.RABBITMQ_DLQ).catch(() => undefined);
    await pubCh.close();
    await pubConn.close();
  });
});
