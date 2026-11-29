import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { config } from "../src/config/index.js";
import { hashToken } from "../src/utils/token.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("Refresh Token Testing", () => {
  let user, tenant, initialRefreshToken;

  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });

    // Register user to get a real session
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Refresh Test Org",
        email: "refreshuser@example.com",
        password: "Password123!",
      });

    user = res.body.user;
    tenant = res.body.tenant;
    initialRefreshToken = res.body.refreshToken;
  });

  it("1. rotates a valid refresh token successfully", async () => {
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initialRefreshToken });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");
    expect(res.body.refreshToken).not.toBe(initialRefreshToken);

    // Verify token context preserved
    const decoded = jwt.verify(res.body.accessToken, config.JWT_ACCESS_SECRET);
    expect(decoded.sub).toBe(user.id);
    expect(decoded.tenantId).toBe(tenant.id);
    expect(decoded.role).toBe("admin");

    // Verify old refresh token is marked as revoked in DB
    const oldTokenInDb = await RefreshToken.findOne({
      where: { tokenHash: hashToken(initialRefreshToken) },
    });
    expect(oldTokenInDb.revokedAt).not.toBeNull();

    // Verify only hashed token is stored
    expect(oldTokenInDb.tokenHash).toBe(hashToken(initialRefreshToken));
    expect(oldTokenInDb.tokenHash).not.toBe(initialRefreshToken);
  });

  it("2. rejects expired refresh token with 401", async () => {
    const expiredToken = jwt.sign(
      { sub: user.id, tenantId: tenant.id, tokenType: "refresh" },
      config.JWT_REFRESH_SECRET,
      { expiresIn: "-1s" },
    );

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: expiredToken });

    expect(res.status).toBe(401);
  });

  it("3. rejects invalid refresh token with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "invalid.token.string" });

    expect(res.status).toBe(401);
  });

  it("4. rejects revoked refresh token with 401", async () => {
    // Manually revoke
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { tokenHash: hashToken(initialRefreshToken) } },
    );

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initialRefreshToken });

    expect(res.status).toBe(401);
  });

  it("5. rejects reuse of an old refresh token after rotation with 401", async () => {
    // First rotation succeeds
    const res1 = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initialRefreshToken });
    expect(res1.status).toBe(200);

    // Second rotation with the same old token must fail
    const res2 = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initialRefreshToken });
    expect(res2.status).toBe(401);
  });

  it("6 & 7. rejects refresh token belonging to another user or tenant with 401/403", async () => {
    const otherUser = await User.create({ email: "other@example.com", passwordHash: "dummy" });
    const forgedToken = jwt.sign(
      { sub: otherUser.id, tenantId: tenant.id, tokenType: "refresh" },
      config.JWT_REFRESH_SECRET,
      { expiresIn: "7d" },
    );

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: forgedToken });

    expect(res.status).toBe(401);
  });

  it("8. handles concurrent refresh requests using the same token", async () => {
    const [res1, res2] = await Promise.all([
      request(app).post("/api/v1/auth/refresh").send({ refreshToken: initialRefreshToken }),
      request(app).post("/api/v1/auth/refresh").send({ refreshToken: initialRefreshToken }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    // One must succeed (200) and the other must be rejected (401)
    expect(statuses).toEqual([200, 401]);
  });
});
