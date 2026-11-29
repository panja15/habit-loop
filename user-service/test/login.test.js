import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("Login Testing", () => {
  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });
  });

  it("authenticates valid email and password successfully (200)", async () => {
    const password = "StrongPassword123!";
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ email: "loginuser@example.com", passwordHash });
    const tenant = await Tenant.create({ name: "Primary Org" });
    await Membership.create({ userId: user.id, tenantId: tenant.id, role: "admin", status: "active" });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "loginuser@example.com", password });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("user");
    expect(res.body.user.email).toBe("loginuser@example.com");
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body).toHaveProperty("tenants");
    expect(res.body.tenants.length).toBe(1);
    expect(res.body.tenants[0].name).toBe("Primary Org");
    expect(res.body).toHaveProperty("accessToken");
  });

  it("rejects incorrect password with 401", async () => {
    const passwordHash = await bcrypt.hash("CorrectPassword123!", 10);
    await User.create({ email: "user@example.com", passwordHash });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "user@example.com", password: "WrongPassword" });

    expect(res.status).toBe(401);
  });

  it("rejects unknown email with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "unknown@example.com", password: "AnyPassword123!" });

    expect(res.status).toBe(401);
  });

  it("rejects inactive user with 403", async () => {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      email: "inactive@example.com",
      passwordHash,
      status: "inactive",
    });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "inactive@example.com", password });

    expect(res.status).toBe(403);
  });

  it("rejects suspended user account with 403", async () => {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      email: "suspended@example.com",
      passwordHash,
      status: "suspended",
    });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "suspended@example.com", password });

    expect(res.status).toBe(403);
  });

  it("returns 200 with empty tenants when user has no active memberships", async () => {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({ email: "nomemberships@example.com", passwordHash });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "nomemberships@example.com", password });

    expect(res.status).toBe(200);
    expect(res.body.tenants).toEqual([]);
  });

  it("returns only active tenant memberships for multi-tenant users", async () => {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ email: "multitenant@example.com", passwordHash });

    const tenantActive = await Tenant.create({ name: "Active Tenant", status: "active" });
    const tenantSuspended = await Tenant.create({ name: "Suspended Tenant", status: "suspended" });
    const tenantSuspendedMembership = await Tenant.create({ name: "Suspended Membership Tenant", status: "active" });

    await Membership.create({ userId: user.id, tenantId: tenantActive.id, role: "admin", status: "active" });
    await Membership.create({ userId: user.id, tenantId: tenantSuspended.id, role: "member", status: "active" });
    await Membership.create({ userId: user.id, tenantId: tenantSuspendedMembership.id, role: "member", status: "suspended" });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "multitenant@example.com", password });

    expect(res.status).toBe(200);
    expect(res.body.tenants.length).toBe(1);
    expect(res.body.tenants[0].id).toBe(tenantActive.id);
  });
});
