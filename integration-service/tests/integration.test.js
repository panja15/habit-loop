import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { app } from "../src/app.js";
import {
  sequelize,
  Integration,
  IntegrationLink,
  ReceivedEvent,
  OutboxEvent,
} from "../src/models/index.js";
import {
  computeHmacSignature,
  decryptSecret,
  encryptSecret,
} from "../src/services/crypto.service.js";
import { outboxRelay } from "../src/services/outbox-relay.service.js";
import { eventPublisher } from "../src/services/event-publisher.service.js";
import { processPartnerEvent } from "../lambda/processPartnerEvent/handler.js";
import { InMemoryStateStore } from "../lambda/processPartnerEvent/stateStore.js";

const JWT_SECRET =
  process.env.JWT_ACCESS_SECRET || "test_access_secret_12345678901234567890";
const SERVICE_TOKEN =
  process.env.ACTIVITY_INTERNAL_SERVICE_TOKEN ||
  "test_internal_service_token_secret";

const generateToken = ({
  userId = crypto.randomUUID(),
  tenantId = crypto.randomUUID(),
  role = "member",
  expiresIn = "1h",
  algorithm = "HS256",
} = {}) => {
  return jwt.sign({ sub: userId, tenantId, role }, JWT_SECRET, {
    algorithm,
    expiresIn,
  });
};

describe("HabitLoop Integration Service - Full Specification Test Suite", () => {
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();

  const tokenA = generateToken({ userId: userA, tenantId: tenantA, role: "member" });
  const tokenB = generateToken({ userId: userB, tenantId: tenantB, role: "member" });

  const validActivityIdA = crypto.randomUUID();
  const otherTenantActivityId = crypto.randomUUID();

  let originalFetch;

  beforeEach(async () => {
    // Clear test tables
    await OutboxEvent.destroy({ where: {}, force: true });
    await ReceivedEvent.destroy({ where: {}, force: true });
    await IntegrationLink.destroy({ where: {}, force: true });
    await Integration.destroy({ where: {}, force: true });

    originalFetch = global.fetch;
    global.fetch = vi.fn(async (url, opts = {}) => {
      const urlStr = String(url);

      // Mock Activity Service GET /api/v1/activities/:id or /api/v1/activity-service/:id
      if (
        urlStr.includes("/api/v1/activity-service") ||
        urlStr.includes("/api/v1/activities")
      ) {
        if (urlStr.includes(validActivityIdA)) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                id: validActivityIdA,
                tenantId: tenantA,
                name: "Morning Run",
              },
            }),
          };
        }
        if (urlStr.includes(otherTenantActivityId)) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                id: otherTenantActivityId,
                tenantId: tenantB,
                name: "Other Tenant Habit",
              },
            }),
          };
        }
        return {
          ok: false,
          status: 404,
          json: async () => ({
            success: false,
            message: "Activity not found",
            errorCode: "ACTIVITY_NOT_FOUND",
          }),
        };
      }

      // Mock Activity Service POST /internal/v1/activity-logs
      if (urlStr.includes("/internal/v1/activity-logs")) {
        const body = JSON.parse(opts.body || "{}");
        const tokenHeader = opts.headers?.["x-service-token"];

        if (tokenHeader !== SERVICE_TOKEN) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              message: "Invalid internal service token",
              errorCode: "UNAUTHORIZED",
            }),
          };
        }

        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              id: crypto.randomUUID(),
              ...body,
              createdAt: new Date().toISOString(),
            },
          }),
        };
      }

      return {
        ok: false,
        status: 503,
        json: async () => ({
          success: false,
          message: "Service unavailable",
          errorCode: "SERVICE_UNAVAILABLE",
        }),
      };
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // ==========================================
  // 1. Integration Registration & Secret Storage
  // ==========================================
  describe("1. Integration Registration & Secret Storage", () => {
    it("1.1 registers integration, returns plaintext secret once, and stores secret encrypted", async () => {
      const res = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          provider: "mock",
          name: "My Fitbit Integration",
          metadata: { device: "Charge 5" },
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.name).toBe("My Fitbit Integration");
      expect(res.body.data.status).toBe("active");
      expect(res.body.data.webhookSecret).toBeDefined();
      expect(res.body.data.webhookSecret.startsWith("hl_sec_")).toBe(true);
      expect(res.body.data.webhookSecretEncrypted).toBeUndefined();

      // Verify DB storage: secret is encrypted, not plaintext
      const dbRecord = await Integration.findByPk(res.body.data.id);
      expect(dbRecord).not.toBeNull();
      expect(dbRecord.webhookSecretEncrypted).not.toBe(res.body.data.webhookSecret);
      expect(dbRecord.webhookSecretEncrypted.includes(":")).toBe(true);

      // Verify decrypted secret matches returned plaintext secret
      const decrypted = decryptSecret(dbRecord.webhookSecretEncrypted);
      expect(decrypted).toBe(res.body.data.webhookSecret);
    });

    it("1.2 GET /:id excludes webhook secret and returns details with links", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          provider: "mock",
          name: "Test Get Integration",
        });

      const integrationId = createRes.body.data.id;

      const getRes = await request(app)
        .get(`/api/v1/integrations/${integrationId}`)
        .set("Authorization", `Bearer ${tokenA}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.id).toBe(integrationId);
      expect(getRes.body.data.webhookSecret).toBeUndefined();
      expect(getRes.body.data.webhookSecretEncrypted).toBeUndefined();
      expect(Array.isArray(getRes.body.data.links)).toBe(true);
    });

    it("1.3 rejects unauthenticated requests with 401", async () => {
      const res = await request(app)
        .get("/api/v1/integrations")
        .send();
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("UNAUTHORIZED");
    });
  });

  // ==========================================
  // 2. Secret Rotation
  // ==========================================
  describe("2. Secret Rotation", () => {
    it("2.1 rotates secret, returning new secret and invalidating old secret", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          provider: "mock",
          name: "Rotation Test",
        });

      const integrationId = createRes.body.data.id;
      const oldSecret = createRes.body.data.webhookSecret;

      // Link so valid signature can succeed
      await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "acc-rot",
          eventType: "activity.completed",
        });

      // Rotate secret
      const rotateRes = await request(app)
        .post(`/api/v1/integrations/${integrationId}/rotate-secret`)
        .set("Authorization", `Bearer ${tokenA}`);

      expect(rotateRes.status).toBe(200);
      expect(rotateRes.body.data.webhookSecret).toBeDefined();
      const newSecret = rotateRes.body.data.webhookSecret;
      expect(newSecret).not.toBe(oldSecret);

      // Verify old secret fails webhook auth
      const rawPayload = JSON.stringify({
        eventId: "test-rot-1",
        externalAccountId: "acc-rot",
        eventType: "activity.completed",
      });
      const timestamp = Math.floor(Date.now() / 1000).toString();

      const oldSignature = computeHmacSignature(oldSecret, timestamp, Buffer.from(rawPayload));
      const failRes = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", oldSignature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(failRes.status).toBe(401);
      expect(failRes.body.errorCode).toBe("INVALID_SIGNATURE");

      // Verify new secret passes webhook auth
      const newSignature = computeHmacSignature(newSecret, timestamp, Buffer.from(rawPayload));
      const successRes = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", newSignature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect([200, 202]).toContain(successRes.status);
    });
  });

  // ==========================================
  // 3. Integration Links & Activity Verification
  // ==========================================
  describe("3. Integration Links", () => {
    it("3.1 creates link after successfully verifying habit in Activity Service", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Link Test" });

      const integrationId = createRes.body.data.id;

      const linkRes = await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "strava_athlete_12345",
          eventType: "activity.completed",
        });

      expect(linkRes.status).toBe(201);
      expect(linkRes.body.data.id).toBeDefined();
      expect(linkRes.body.data.activityId).toBe(validActivityIdA);
      expect(linkRes.body.data.externalAccountId).toBe("strava_athlete_12345");
      expect(linkRes.body.data.eventType).toBe("activity.completed");
    });

    it("3.2 fails with 404 when habit does not exist", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Link 404 Test" });

      const integrationId = createRes.body.data.id;
      const nonExistentId = crypto.randomUUID();

      const linkRes = await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: nonExistentId,
          externalAccountId: "acc_1",
          eventType: "activity.completed",
        });

      expect(linkRes.status).toBe(404);
      expect(linkRes.body.errorCode).toBe("ACTIVITY_NOT_FOUND");
    });

    it("3.3 fails with 404 when attempting to link habit from a different tenant", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Cross Tenant Test" });

      const integrationId = createRes.body.data.id;

      const linkRes = await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: otherTenantActivityId, // Belongs to tenantB
          externalAccountId: "acc_cross",
          eventType: "activity.completed",
        });

      expect(linkRes.status).toBe(404);
      expect(linkRes.body.errorCode).toBe("ACTIVITY_NOT_FOUND");
    });

    it("3.4 fails with 409 on duplicate link for same externalAccountId and eventType", async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Duplicate Link Test" });

      const integrationId = createRes.body.data.id;

      await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "user_dup",
          eventType: "activity.completed",
        });

      const dupRes = await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "user_dup",
          eventType: "activity.completed",
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.errorCode).toBe("DUPLICATE_LINK");
    });
  });

  // ==========================================
  // 4. Webhook Authentication & Security
  // ==========================================
  describe("4. Webhook Authentication & Security", () => {
    let integrationId;
    let webhookSecret;

    beforeEach(async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Webhook Auth Suite" });
      integrationId = createRes.body.data.id;
      webhookSecret = createRes.body.data.webhookSecret;
    });

    it("4.1 rejects webhook when required headers are missing with 401", async () => {
      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .send({ eventId: "e1" });

      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("MISSING_WEBHOOK_HEADERS");
    });

    it("4.2 rejects webhook with invalid HMAC signature with 401", async () => {
      const rawPayload = JSON.stringify({ eventId: "e2" });
      const timestamp = Math.floor(Date.now() / 1000).toString();

      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", "deadbeef1234567890abcdefdeadbeef1234567890abcdefdeadbeef12345678")
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("INVALID_SIGNATURE");
    });

    it("4.3 rejects webhook with timestamp beyond replay tolerance (> 300s old)", async () => {
      const rawPayload = JSON.stringify({ eventId: "e3" });
      const oldTimestamp = (Math.floor(Date.now() / 1000) - 400).toString();
      const signature = computeHmacSignature(webhookSecret, oldTimestamp, Buffer.from(rawPayload));

      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", oldTimestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("TIMESTAMP_OUT_OF_BOUNDS");
    });

    it("4.4 rejects webhook for inactive or revoked integration with 401", async () => {
      // Revoke integration
      await request(app)
        .delete(`/api/v1/integrations/${integrationId}`)
        .set("Authorization", `Bearer ${tokenA}`);

      const rawPayload = JSON.stringify({ eventId: "e4" });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = computeHmacSignature(webhookSecret, timestamp, Buffer.from(rawPayload));

      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("INTEGRATION_INACTIVE");
    });
  });

  // ==========================================
  // 5. Deduplication & Idempotency
  // ==========================================
  describe("5. Deduplication & Idempotency", () => {
    let integrationId;
    let webhookSecret;

    beforeEach(async () => {
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "Deduplication Suite" });
      integrationId = createRes.body.data.id;
      webhookSecret = createRes.body.data.webhookSecret;

      // Create valid link
      await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "user_dedup_1",
          eventType: "activity.completed",
        });
    });

    it("5.1 accepts valid webhook and writes ReceivedEvent and OutboxEvent", async () => {
      const externalEventId = "evt_unique_100";
      const rawPayload = JSON.stringify({
        eventId: externalEventId,
        externalAccountId: "user_dedup_1",
        eventType: "activity.completed",
        occurredAt: "2026-11-23T08:00:00Z",
      });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = computeHmacSignature(webhookSecret, timestamp, Buffer.from(rawPayload));

      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(res.status).toBe(202);
      expect(res.body.success).toBe(true);
      expect(res.body.received).toBe(true);

      const receivedInDb = await ReceivedEvent.findOne({
        where: { externalEventId, integrationId },
      });
      expect(receivedInDb).not.toBeNull();
      expect(receivedInDb.status).toBe("received");

      const outboxInDb = await OutboxEvent.findByPk(receivedInDb.id);
      expect(outboxInDb).not.toBeNull();
      expect(outboxInDb.eventType).toBe("IntegrationEventReceived");
    });

    it("5.2 deduplicates duplicate eventId returning 200 without creating a duplicate outbox event", async () => {
      const externalEventId = "evt_duplicate_200";
      const rawPayload = JSON.stringify({
        eventId: externalEventId,
        externalAccountId: "user_dedup_1",
        eventType: "activity.completed",
      });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = computeHmacSignature(webhookSecret, timestamp, Buffer.from(rawPayload));

      // First request
      const firstRes = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);
      expect(firstRes.status).toBe(202);

      const outboxCountBefore = await OutboxEvent.count();

      // Duplicate request with same externalEventId
      const secondRes = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(secondRes.status).toBe(200);
      expect(secondRes.body.deduplicated).toBe(true);

      const outboxCountAfter = await OutboxEvent.count();
      expect(outboxCountAfter).toBe(outboxCountBefore); // No new outbox event
    });

    it("5.3 marks unlinked / orphan webhook as rejected with 422 without outbox event", async () => {
      const rawPayload = JSON.stringify({
        eventId: "evt_orphan_300",
        externalAccountId: "unlinked_account_999",
        eventType: "activity.completed",
      });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = computeHmacSignature(webhookSecret, timestamp, Buffer.from(rawPayload));

      const res = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(res.status).toBe(422);
      expect(res.body.rejected).toBe(true);
      expect(res.body.reason).toBe("no_integration_link");

      // Verify DB has received_event with status 'rejected'
      const receivedInDb = await ReceivedEvent.findOne({
        where: { externalEventId: "evt_orphan_300" },
      });
      expect(receivedInDb).not.toBeNull();
      expect(receivedInDb.status).toBe("rejected");
      expect(receivedInDb.failureReason).toBe("no_integration_link");

      // Verify NO outbox event created
      const outboxInDb = await OutboxEvent.findByPk(receivedInDb.id);
      expect(outboxInDb).toBeNull();
    });
  });

  // ==========================================
  // 6. Partner Event Processor ("The Lambda")
  // ==========================================
  describe("6. Partner Event Processor ('The Lambda')", () => {
    it("6.1 processes event, calls Activity Service internal endpoint, and updates state store", async () => {
      const stateStore = new InMemoryStateStore();
      const eventId = "lambda-test-evt-1";

      const event = {
        eventId,
        tenantId: tenantA,
        userId: userA,
        activityId: validActivityIdA,
        externalAccountId: "act_user_1",
        eventType: "activity.completed",
        occurredAt: "2026-11-23T07:30:00Z",
        status: "completed",
        provider: "mock",
        externalEventId: "partner-ext-99",
      };

      const result = await processPartnerEvent(event, {
        stateStore,
        activityServiceUrl: "http://localhost:3092",
        internalToken: SERVICE_TOKEN,
      });

      expect(result.success).toBe(true);
      expect(result.processed).toBe(true);
      expect(result.eventId).toBe(eventId);

      // Verify state in store
      const state = await stateStore.getState(eventId);
      expect(state.status).toBe("succeeded");
      expect(state.completedAt).toBeDefined();

      // Verify second invocation is idempotent (drops message)
      const secondResult = await processPartnerEvent(event, {
        stateStore,
        activityServiceUrl: "http://localhost:3092",
        internalToken: SERVICE_TOKEN,
      });

      expect(secondResult.success).toBe(true);
      expect(secondResult.processed).toBe(false);
      expect(secondResult.reason).toBe("ALREADY_COMPLETED");
    });
  });

  // ==========================================
  // 7. End-to-End Ingestion, Outbox Relay & Lambda
  // ==========================================
  describe("7. End-to-End Pipeline", () => {
    it("7.1 full flow: Webhook -> ReceivedEvent -> OutboxEvent -> Relay -> Lambda -> Activity Service", async () => {
      // 1. Create integration & link
      const createRes = await request(app)
        .post("/api/v1/integrations")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ provider: "mock", name: "E2E Pipeline Test" });

      const integrationId = createRes.body.data.id;
      const secret = createRes.body.data.webhookSecret;

      await request(app)
        .post(`/api/v1/integrations/${integrationId}/links`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          activityId: validActivityIdA,
          externalAccountId: "e2e_user",
          eventType: "activity.completed",
        });

      // 2. Wire local processor to eventPublisher
      const stateStore = new InMemoryStateStore();
      eventPublisher.registerSubscriber(async (event) => {
        return processPartnerEvent(event, {
          stateStore,
          activityServiceUrl: "http://localhost:3092",
          internalToken: SERVICE_TOKEN,
        });
      });

      // 3. Send Webhook
      const externalEventId = "e2e_event_888";
      const rawPayload = JSON.stringify({
        eventId: externalEventId,
        externalAccountId: "e2e_user",
        eventType: "activity.completed",
        occurredAt: "2026-11-23T06:00:00Z",
      });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = computeHmacSignature(secret, timestamp, Buffer.from(rawPayload));

      const webhookRes = await request(app)
        .post("/api/v1/integrations/webhooks/mock")
        .set("x-habitloop-integration-id", integrationId)
        .set("x-habitloop-timestamp", timestamp)
        .set("x-habitloop-signature", signature)
        .set("Content-Type", "application/json")
        .send(rawPayload);

      expect(webhookRes.status).toBe(202);

      // Verify pending outbox
      const pendingOutbox = await OutboxEvent.findOne({ where: { status: "pending" } });
      expect(pendingOutbox).not.toBeNull();

      // 4. Trigger Outbox Relay manually
      await outboxRelay.processOutbox();

      // 5. Verify outbox event is now published
      const publishedOutbox = await OutboxEvent.findByPk(pendingOutbox.id);
      expect(publishedOutbox.status).toBe("published");
      expect(publishedOutbox.publishedAt).not.toBeNull();

      // 6. Verify Lambda processed and updated state store
      const state = await stateStore.getState(pendingOutbox.payload.eventId);
      expect(state).not.toBeNull();
      expect(state.status).toBe("succeeded");
    });
  });
});
