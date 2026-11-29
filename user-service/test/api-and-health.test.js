import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { User, Tenant, Membership, RefreshToken } from "../src/models/index.js";

describe("API Endpoints & Health Check Testing", () => {
  beforeEach(async () => {
    await RefreshToken.destroy({ where: {}, truncate: true, cascade: true });
    await Membership.destroy({ where: {}, truncate: true, cascade: true });
    await Tenant.destroy({ where: {}, truncate: true, cascade: true });
    await User.destroy({ where: {}, truncate: true, cascade: true });
  });

  it("GET /health returns 200 OK and service status", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: "user-service",
      status: "OK",
    });
  });

  it("returns 404 AppError structure for unknown routes", async () => {
    const res = await request(app).get("/api/v1/unknown-endpoint");

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("success", false);
    expect(res.body).toHaveProperty("errorCode", "ROUTE_NOT_FOUND");
    expect(res.body).toHaveProperty("message");
  });

  it("verifies full end-to-end authentication lifecycle and checks response sanitization", async () => {
    // 1. Register
    const regRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        tenantName: "E2E Corp",
        email: "e2e@example.com",
        password: "Password123!",
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user).toBeDefined();
    expect(regRes.body.tenant).toBeDefined();
    expect(regRes.body.accessToken).toBeDefined();
    expect(regRes.body.refreshToken).toBeDefined();

    // Verify no Sequelize metadata or DB connections leaked
    const regJson = JSON.stringify(regRes.body);
    expect(regJson).not.toContain("connectionManager");
    expect(regJson).not.toContain("passwordHash");
    expect(regJson).not.toContain("sequelize");

    // 2. Login
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "e2e@example.com",
        password: "Password123!",
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe("e2e@example.com");
    expect(loginRes.body.tenants.length).toBe(1);

    const loginJson = JSON.stringify(loginRes.body);
    expect(loginJson).not.toContain("passwordHash");
    expect(loginJson).not.toContain("connectionManager");

    // 3. Select Tenant
    const selectRes = await request(app)
      .post("/api/v1/auth/select-tenant")
      .set("Authorization", `Bearer ${loginRes.body.accessToken}`)
      .send({ tenantId: loginRes.body.tenants[0].id });

    expect(selectRes.status).toBe(200);
    expect(selectRes.body.accessToken).toBeDefined();
    expect(selectRes.body.refreshToken).toBeDefined();
    expect(selectRes.body.tenant.name).toBe("E2E Corp");

    // 4. Refresh Token
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: selectRes.body.refreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeDefined();
    expect(refreshRes.body.refreshToken).toBeDefined();

    // 5. Logout
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${refreshRes.body.accessToken}`)
      .send({ refreshToken: refreshRes.body.refreshToken });

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.message).toBe("Logged out successfully");
  });
});
