import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { config } from "../src/config/index.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("JWT Testing", () => {
  let user, tenant, validAccessToken, validRefreshToken;

  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });

    tenant = await Tenant.create({ name: "JWT Org", status: "active" });
    user = await User.create({ email: "jwtuser@example.com", passwordHash: "dummyhash" });
    await Membership.create({ userId: user.id, tenantId: tenant.id, role: "admin", status: "active" });

    validAccessToken = jwt.sign(
      { sub: user.id, tenantId: tenant.id, role: "admin" },
      config.JWT_ACCESS_SECRET,
      { expiresIn: "15m" },
    );

    validRefreshToken = jwt.sign(
      { sub: user.id, tenantId: tenant.id, tokenType: "refresh" },
      config.JWT_REFRESH_SECRET,
      { expiresIn: "7d" },
    );
  });

  it("accepts valid access token on protected endpoint", async () => {
    // Logout with valid token
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${validAccessToken}`)
      .send({ refreshToken: "dummy" });

    // Should fail with 400 or 401 on refresh token verify, NOT 401 on access token auth
    expect(res.status).not.toBe(500);
    expect(res.body.message).not.toBe("Invalid access token");
    expect(res.body.message).not.toBe("Authentication required");
  });

  it("rejects missing Authorization header with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .send({ refreshToken: validRefreshToken });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Authentication required");
  });

  it("rejects malformed Bearer token with 401", async () => {
    const res1 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", "NotBearer token")
      .send({ refreshToken: validRefreshToken });
    expect(res1.status).toBe(401);

    const res2 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", "Bearer not-a-valid-jwt")
      .send({ refreshToken: validRefreshToken });
    expect(res2.status).toBe(401);
  });

  it("rejects invalid signature with 401", async () => {
    const forgedToken = jwt.sign(
      { sub: user.id, tenantId: tenant.id, role: "admin" },
      "completely_wrong_secret",
    );

    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${forgedToken}`)
      .send({ refreshToken: validRefreshToken });

    expect(res.status).toBe(401);
  });

  it("rejects expired access token with 401", async () => {
    const expiredToken = jwt.sign(
      { sub: user.id, tenantId: tenant.id, role: "admin" },
      config.JWT_ACCESS_SECRET,
      { expiresIn: "-1s" },
    );

    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${expiredToken}`)
      .send({ refreshToken: validRefreshToken });

    expect(res.status).toBe(401);
  });

  it("rejects refresh token used as access token with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${validRefreshToken}`)
      .send({ refreshToken: validRefreshToken });

    expect(res.status).toBe(401);
  });

  it("rejects access token used as refresh token on /refresh with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: validAccessToken });

    expect(res.status).toBe(401);
  });

  it("rejects access token with missing required JWT claims (sub, tenantId, role) with 401", async () => {
    // Missing role
    const tokenNoRole = jwt.sign(
      { sub: user.id, tenantId: tenant.id },
      config.JWT_ACCESS_SECRET,
    );
    const res1 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${tokenNoRole}`)
      .send({ refreshToken: validRefreshToken });
    expect(res1.status).toBe(401);

    // Missing tenantId on tenant-scoped route
    const tokenNoTenant = jwt.sign(
      { sub: user.id, role: "admin" },
      config.JWT_ACCESS_SECRET,
    );
    const res2 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${tokenNoTenant}`)
      .send({ refreshToken: validRefreshToken });
    expect(res2.status).toBe(401);

    // Missing sub
    const tokenNoSub = jwt.sign(
      { tenantId: tenant.id, role: "admin" },
      config.JWT_ACCESS_SECRET,
    );
    const res3 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${tokenNoSub}`)
      .send({ refreshToken: validRefreshToken });
    expect(res3.status).toBe(401);
  });
});
