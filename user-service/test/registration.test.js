import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { sequelize, User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("Registration Testing", () => {
  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });
  });

  it("1. registers a new tenant and admin user successfully (201)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Acme Corp",
        email: "admin@acme.com",
        password: "Password123!",
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("user");
    expect(res.body.user).toHaveProperty("id");
    expect(res.body.user.email).toBe("admin@acme.com");
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();

    expect(res.body).toHaveProperty("tenant");
    expect(res.body.tenant.name).toBe("Acme Corp");
    expect(res.body.tenant.role).toBe("admin");

    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");

    // 2. Verify tenant creation in DB
    const tenantInDb = await Tenant.findByPk(res.body.tenant.id);
    expect(tenantInDb).not.toBeNull();
    expect(tenantInDb.name).toBe("Acme Corp");

    // 3. Verify user creation in DB
    const userInDb = await User.findByPk(res.body.user.id);
    expect(userInDb).not.toBeNull();
    expect(userInDb.email).toBe("admin@acme.com");

    // 4. Verify admin membership creation in DB
    const membershipInDb = await Membership.findOne({
      where: { userId: userInDb.id, tenantId: tenantInDb.id },
    });
    expect(membershipInDb).not.toBeNull();
    expect(membershipInDb.role).toBe("admin");
    expect(membershipInDb.status).toBe("active");

    // 5. Verify refresh token creation in DB
    const refreshTokenInDb = await RefreshToken.findOne({
      where: { userId: userInDb.id, tenantId: tenantInDb.id },
    });
    expect(refreshTokenInDb).not.toBeNull();
    expect(refreshTokenInDb.tokenHash).toBeDefined();
    expect(refreshTokenInDb.revokedAt).toBeNull();
  });

  it("6. registers another tenant with another user successfully", async () => {
    const res1 = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Tenant Alpha",
        email: "alpha@example.com",
        password: "AlphaPassword123!",
      });
    expect(res1.status).toBe(201);

    const res2 = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Tenant Beta",
        email: "beta@example.com",
        password: "BetaPassword123!",
      });
    expect(res2.status).toBe(201);

    expect(res1.body.tenant.id).not.toBe(res2.body.tenant.id);
    expect(res1.body.user.id).not.toBe(res2.body.user.id);
  });

  it("7. rejects duplicate email registration with 409", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "First Corp",
        email: "duplicate@example.com",
        password: "SecurePassword123!",
      });

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Second Corp",
        email: "DUPLICATE@example.com",
        password: "AnotherPassword123!",
      });

    expect(res.status).toBe(409);
  });

  it("8. rejects registration with missing fields with 400", async () => {
    const resNoTenant = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "valid@example.com",
        password: "ValidPassword123!",
      });
    expect(resNoTenant.status).toBe(400);

    const resNoEmail = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Org",
        password: "ValidPassword123!",
      });
    expect(resNoEmail.status).toBe(400);

    const resNoPassword = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Org",
        email: "valid@example.com",
      });
    expect(resNoPassword.status).toBe(400);
  });

  it("9. rejects registration with invalid email with 400", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Org",
        email: "not-an-email",
        password: "Password123!",
      });
    expect(res.status).toBe(400);
  });

  it("10. rejects registration with weak password (< 8 chars) with 400", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Org",
        email: "user@example.com",
        password: "123",
      });
    expect(res.status).toBe(400);
  });

  it("ensures failed registration does not leave partial tenant/user records", async () => {
    const beforeTenants = await Tenant.count();
    const beforeUsers = await User.count();
    const beforeMemberships = await Membership.count();

    // Trigger failure by duplicate email inside transaction
    await User.create({
      email: "existing@example.com",
      passwordHash: "dummyhash",
    });

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "Orphaned Tenant Attempt",
        email: "existing@example.com",
        password: "Password123!",
      });

    expect(res.status).toBe(409);

    const orphanedTenant = await Tenant.findOne({
      where: { name: "Orphaned Tenant Attempt" },
    });
    expect(orphanedTenant).toBeNull();
  });
});
