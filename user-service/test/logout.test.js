import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { config } from "../src/config/index.js";
import { hashToken } from "../src/utils/token.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("Logout Testing", () => {
  let user, tenant, accessToken, refreshToken;

  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Logout Org",
        email: "logoutuser@example.com",
        password: "Password123!",
      });

    user = res.body.user;
    tenant = res.body.tenant;
    accessToken = res.body.accessToken;
    refreshToken = res.body.refreshToken;
  });

  it("logs out successfully and revokes matching refresh token (200)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Logged out successfully");

    const tokenInDb = await RefreshToken.findOne({
      where: { tokenHash: hashToken(refreshToken) },
    });
    expect(tokenInDb.revokedAt).not.toBeNull();
  });

  it("rejects logout with missing refresh token with 400", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it("rejects logout with invalid refresh token with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken: "invalid-token" });

    expect(res.status).toBe(401);
  });

  it("rejects logout when token belongs to another user with 401", async () => {
    const otherToken = jwt.sign(
      { sub: "00000000-0000-0000-0000-000000000000", tenantId: tenant.id, tokenType: "refresh" },
      config.JWT_REFRESH_SECRET,
      { expiresIn: "7d" },
    );

    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken: otherToken });

    expect(res.status).toBe(401);
  });

  it("rejects reuse of a revoked token after logout with 401", async () => {
    // First logout succeeds
    const res1 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken });
    expect(res1.status).toBe(200);

    // Second logout with same revoked token fails
    const res2 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken });
    expect(res2.status).toBe(401);
  });
});
