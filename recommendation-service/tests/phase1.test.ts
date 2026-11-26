import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { config, loadConfig } from "../src/config/index.js";
import AppError from "../src/utils/appError.js";
import { buildLogMeta, redactSecrets } from "../src/utils/logger.js";
import { verifyToken } from "../src/utils/token.js";
import { validate } from "../src/middlewares/validate.middleware.js";
import { errorHandler } from "../src/middlewares/error.middleware.js";
import {
  Recommendation,
  RecommendationState,
  ProcessedEvent,
  sequelize,
} from "../src/models/index.js";
import { app } from "../src/app.js";

describe("Phase 1: Shared Ports, Config, Models & Health", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loadConfig validates environment variables and rejects invalid numeric bounds without leaking secrets", () => {
    const valid = loadConfig({ PORT: "3099", JWT_ACCESS_SECRET: "secret-abc" });
    expect(valid.PORT).toBe(3099);

    expect(() =>
      loadConfig({ TIMING_MIN_SHARE: "1.5", JWT_ACCESS_SECRET: "super-secret" }),
    ).toThrow(/TIMING_MIN_SHARE/);
    expect(() =>
      loadConfig({ TIMING_MIN_SHARE: "1.5", JWT_ACCESS_SECRET: "super-secret" }),
    ).not.toThrow(/super-secret/);
  });

  it("AppError matches user-service error properties and helpers", () => {
    const err = new AppError("Not found", 404, "NOT_FOUND");
    expect(err.statusCode).toBe(404);
    expect(err.errorCode).toBe("NOT_FOUND");
    expect(err.success).toBe(false);
    expect(err.isOperational).toBe(true);
    expect(AppError.conflict("Outdated", "RECOMMENDATION_OUTDATED").statusCode).toBe(409);
  });

  it("logger redacts secrets, Bearer tokens, JWTs, DB URIs, and handles circular objects", () => {
    const circular: Record<string, unknown> = {
      authorization: "Bearer my.secret.token",
      password: "hidden",
      raw: "postgres://user:pass123@localhost:5432/db",
    };
    circular["self"] = circular;

    const redacted = redactSecrets(circular) as Record<string, unknown>;
    expect(redacted["authorization"]).toBe("[REDACTED]");
    expect(redacted["password"]).toBe("[REDACTED]");
    expect(redacted["raw"]).toBe("postgres://user:[REDACTED]@localhost:5432/db");
    expect(redacted["self"]).toBe("[Circular]");

    const meta = buildLogMeta(null, { userId: "u-1" });
    expect(meta.userId).toBe("u-1");
    expect(meta.correlationId).toBeNull();
  });

  it("verifyToken enforces HS256, valid claims, and rejects refresh/wrong-alg tokens", async () => {
    const validJwt = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "member",
      },
      config.JWT_ACCESS_SECRET,
      { algorithm: "HS256", expiresIn: "15m" },
    );

    const verified = await verifyToken(validJwt, config.JWT_ACCESS_SECRET);
    expect(verified.sub).toBe("11111111-1111-4111-8111-111111111111");
    expect(verified.role).toBe("member");

    const refreshJwt = jwt.sign(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "member",
        tokenType: "refresh",
      },
      config.JWT_ACCESS_SECRET,
      { algorithm: "HS256" },
    );
    await expect(verifyToken(refreshJwt, config.JWT_ACCESS_SECRET)).rejects.toThrow();

    const noneAlgToken = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")}.${Buffer.from(
      JSON.stringify({
        sub: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        role: "member",
      }),
    ).toString("base64url")}.`;
    await expect(verifyToken(noneAlgToken, config.JWT_ACCESS_SECRET)).rejects.toThrow();
  });

  it("validate middleware rejects unknown fields and maps Zod errors to 400 AppError", async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      "/test",
      validate(z.object({ count: z.number().int() }).strict(), "body"),
      (req, res) => {
        res.status(200).json({ ok: true, body: req.body });
      },
    );
    testApp.use(errorHandler);

    const bad = await request(testApp).post("/test").send({ count: 1, extra: "no" });
    expect(bad.status).toBe(400);
    expect(bad.body.success).toBe(false);
    expect(bad.body.errorCode).toBe("VALIDATION_ERROR");

    const good = await request(testApp).post("/test").send({ count: 5 });
    expect(good.status).toBe(200);
  });

  it("Sequelize models are initialized cleanly with expected table names", () => {
    expect(Recommendation.tableName).toBe("recommendations");
    expect(RecommendationState.tableName).toBe("recommendation_states");
    expect(ProcessedEvent.tableName).toBe("processed_events");
  });

  it("GET /health reports UP when DB authenticate succeeds and 503 DEGRADED when DB fails", async () => {
    vi.spyOn(sequelize, "authenticate").mockResolvedValueOnce();
    const resUp = await request(app).get("/health");
    expect(resUp.status).toBe(200);
    expect(resUp.body.status).toBe("UP");
    expect(resUp.headers["x-correlation-id"]).toBeTruthy();

    vi.spyOn(sequelize, "authenticate").mockRejectedValueOnce(new Error("DB down"));
    const resDown = await request(app).get("/health");
    expect(resDown.status).toBe(503);
    expect(resDown.body.status).toBe("DEGRADED");
    expect(resDown.body.dependencies.database).toBe("down");
  });
});
