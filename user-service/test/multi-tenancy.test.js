import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { config } from "../src/config/index.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("Multi-Tenancy Testing", () => {
  let tenantA, tenantB;
  let alice, bob, charlie;
  let aliceToken, bobToken, charlieToken;

  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });

    tenantA = await Tenant.create({ name: "Tenant A", status: "active" });
    tenantB = await Tenant.create({ name: "Tenant B", status: "active" });

    alice = await User.create({ email: "alice@example.com", passwordHash: "dummyhash" });
    bob = await User.create({ email: "bob@example.com", passwordHash: "dummyhash" });
    charlie = await User.create({ email: "charlie@example.com", passwordHash: "dummyhash" });

    // Alice belongs to Tenant A (admin)
    await Membership.create({ userId: alice.id, tenantId: tenantA.id, role: "admin", status: "active" });

    // Bob belongs to Tenant B (member)
    await Membership.create({ userId: bob.id, tenantId: tenantB.id, role: "member", status: "active" });

    // Charlie belongs to Tenant A (member) and Tenant B (admin)
    await Membership.create({ userId: charlie.id, tenantId: tenantA.id, role: "member", status: "active" });
    await Membership.create({ userId: charlie.id, tenantId: tenantB.id, role: "admin", status: "active" });

    aliceToken = jwt.sign({ sub: alice.id }, config.JWT_ACCESS_SECRET);
    bobToken = jwt.sign({ sub: bob.id }, config.JWT_ACCESS_SECRET);
    charlieToken = jwt.sign({ sub: charlie.id }, config.JWT_ACCESS_SECRET);
  });

  it("1. Alice can select Tenant A", async () => {
    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${aliceToken}`)
      .send({ tenantId: tenantA.id });

    expect(res.status).toBe(200);
    expect(res.body.tenant.id).toBe(tenantA.id);
    expect(res.body.tenant.role).toBe("admin");

    const decoded = jwt.verify(res.body.accessToken, config.JWT_ACCESS_SECRET);
    expect(decoded.sub).toBe(alice.id);
    expect(decoded.tenantId).toBe(tenantA.id);
    expect(decoded.role).toBe("admin");
  });

  it("2. Bob can select Tenant B", async () => {
    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${bobToken}`)
      .send({ tenantId: tenantB.id });

    expect(res.status).toBe(200);
    expect(res.body.tenant.id).toBe(tenantB.id);
    expect(res.body.tenant.role).toBe("member");

    const decoded = jwt.verify(res.body.accessToken, config.JWT_ACCESS_SECRET);
    expect(decoded.sub).toBe(bob.id);
    expect(decoded.tenantId).toBe(tenantB.id);
    expect(decoded.role).toBe("member");
  });

  it("3. Alice cannot select Tenant B (403)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${aliceToken}`)
      .send({ tenantId: tenantB.id });

    expect(res.status).toBe(403);
  });

  it("4. Bob cannot select Tenant A (403)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${bobToken}`)
      .send({ tenantId: tenantA.id });

    expect(res.status).toBe(403);
  });

  it("5 & 6. User can belong to multiple tenants with tenant-specific roles", async () => {
    // Charlie selects Tenant A -> member
    const resA = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${charlieToken}`)
      .send({ tenantId: tenantA.id });

    expect(resA.status).toBe(200);
    expect(resA.body.tenant.role).toBe("member");

    // Charlie selects Tenant B -> admin
    const resB = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${charlieToken}`)
      .send({ tenantId: tenantB.id });

    expect(resB.status).toBe(200);
    expect(resB.body.tenant.role).toBe("admin");
  });

  it("7. Suspended memberships cannot access their tenant (403)", async () => {
    const suspendedUser = await User.create({ email: "suspendedmem@example.com", passwordHash: "dummyhash" });
    await Membership.create({
      userId: suspendedUser.id,
      tenantId: tenantA.id,
      role: "member",
      status: "suspended",
    });

    const token = jwt.sign({ sub: suspendedUser.id }, config.JWT_ACCESS_SECRET);

    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantId: tenantA.id });

    expect(res.status).toBe(403);
  });

  it("8. Suspended tenants cannot be selected (403)", async () => {
    const suspendedTenant = await Tenant.create({ name: "Suspended Org", status: "suspended" });
    const user = await User.create({ email: "suspuser@example.com", passwordHash: "dummyhash" });
    await Membership.create({
      userId: user.id,
      tenantId: suspendedTenant.id,
      role: "admin",
      status: "active",
    });

    const token = jwt.sign({ sub: user.id }, config.JWT_ACCESS_SECRET);

    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantId: suspendedTenant.id });

    expect(res.status).toBe(403);
  });

  it("9 & 10. Tenant authorization is based on DB membership, matching JWT claims", async () => {
    const res = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${aliceToken}`)
      .send({ tenantId: tenantA.id, role: "superadmin" }); // Attempt role spoofing in body

    expect(res.status).toBe(200);
    // Role must be "admin" from database, not "superadmin" from request body
    expect(res.body.tenant.role).toBe("admin");

    const decoded = jwt.verify(res.body.accessToken, config.JWT_ACCESS_SECRET);
    expect(decoded.role).toBe("admin");
    expect(decoded.tenantId).toBe(tenantA.id);
    expect(decoded.sub).toBe(alice.id);
  });
});
