import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";

process.env.NODE_ENV = "test";
process.env.INTERNAL_SECRET = "test_internal_secret_value";

const { app } = await import("../src/app.js");
const { config } = await import("../src/config/index.js");
const { redactSecrets } = await import("../src/utils/logger.js");

function startServer(appToListen) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(appToListen);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        server,
        port: address.port,
        url: `http://127.0.0.1:${address.port}`,
      });
    });
    server.on("error", reject);
  });
}

function stopServer(server) {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

test("Gateway Health Check", async () => {
  const { server, url } = await startServer(app);
  try {
    const res = await fetch(`${url}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "UP");
  } finally {
    await stopServer(server);
  }
});

test("Gateway Correlation ID header generation", async () => {
  const { server, url } = await startServer(app);
  try {
    const res = await fetch(`${url}/health`);
    const correlationHeader = res.headers.get("x-correlation-id");
    assert.ok(correlationHeader, "Should return an x-correlation-id header");

    const customId = "custom-test-correlation-123";
    const res2 = await fetch(`${url}/health`, {
      headers: { "x-correlation-id": customId },
    });
    assert.equal(res2.headers.get("x-correlation-id"), customId);
  } finally {
    await stopServer(server);
  }
});

test("Gateway Auth Proxy to User Service", async () => {
  let downstreamReceived = null;

  // Mock downstream user-service
  const downstreamApp = express();
  downstreamApp.use(express.json());
  downstreamApp.post("/api/v1/auth/login", (req, res) => {
    downstreamReceived = {
      path: req.originalUrl,
      headers: req.headers,
      body: req.body,
    };
    res.status(200).json({
      success: true,
      data: {
        accessToken: "mock_jwt_token",
      },
    });
  });

  const { server: downstreamServer, port: downstreamPort } =
    await startServer(downstreamApp);

  // Set gateway's USER_SERVICE_URL to the mock downstream server
  config.USER_SERVICE_URL = `http://127.0.0.1:${downstreamPort}`;

  const { server: gatewayServer, url: gatewayUrl } = await startServer(app);

  try {
    const res = await fetch(`${gatewayUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-correlation-id": "corr-auth-proxy-test",
      },
      body: JSON.stringify({
        email: "test@example.com",
        password: "secret_password",
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.data.accessToken, "mock_jwt_token");

    assert.ok(
      downstreamReceived,
      "Downstream service should have received request",
    );
    assert.equal(downstreamReceived.path, "/api/v1/auth/login");
    assert.equal(
      downstreamReceived.headers["x-correlation-id"],
      "corr-auth-proxy-test",
    );
    assert.equal(
      downstreamReceived.headers["x-internal-secret"],
      config.INTERNAL_SECRET,
    );
    assert.equal(downstreamReceived.body.email, "test@example.com");
  } finally {
    await stopServer(gatewayServer);
    await stopServer(downstreamServer);
  }
});

test("Gateway Activity Proxy forwards requests to Activity Service", async () => {
  let activityDownstreamReceived = null;

  const mockActivityApp = express();
  mockActivityApp.use(express.json());
  mockActivityApp.get("/api/v1/activities", (req, res) => {
    activityDownstreamReceived = {
      path: req.originalUrl,
      headers: req.headers,
    };
    res.status(200).json({
      success: true,
      data: [{ id: "act-123", name: "Morning Run" }],
    });
  });

  const { server: activityServer, port: activityPort } =
    await startServer(mockActivityApp);

  config.ACTIVITY_SERVICE_URL = `http://127.0.0.1:${activityPort}`;

  const { server: gatewayServer, url: gatewayUrl } = await startServer(app);

  try {
    const res = await fetch(`${gatewayUrl}/api/v1/activities`, {
      method: "GET",
      headers: {
        "x-correlation-id": "corr-activity-proxy-test",
        Authorization: "Bearer mock_token",
      },
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.data[0].name, "Morning Run");

    assert.ok(activityDownstreamReceived);
    assert.equal(activityDownstreamReceived.path, "/api/v1/activities");
    assert.equal(
      activityDownstreamReceived.headers["x-correlation-id"],
      "corr-activity-proxy-test",
    );
    assert.equal(
      activityDownstreamReceived.headers["x-internal-secret"],
      config.INTERNAL_SECRET,
    );
  } finally {
    await stopServer(gatewayServer);
    await stopServer(activityServer);
  }
});

test("Gateway returns 502 when downstream service is unreachable", async () => {
  // Point to an unused local port
  config.USER_SERVICE_URL = "http://127.0.0.1:49999";

  const { server: gatewayServer, url: gatewayUrl } = await startServer(app);
  try {
    const res = await fetch(`${gatewayUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com" }),
    });

    assert.equal(res.status, 502);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.errorCode, "PROXY_CLUSTER_ERROR");
  } finally {
    await stopServer(gatewayServer);
  }
});

test("Gateway Integration Proxy forwards requests to Integration Service", async () => {
  let downstreamReceived = null;
  const mockIntegrationApp = express();
  mockIntegrationApp.use(express.json());
  mockIntegrationApp.get("/api/v1/integrations", (req, res) => {
    downstreamReceived = {
      path: req.originalUrl,
      headers: req.headers,
    };
    res.status(200).json({ success: true, data: [] });
  });

  const { server: integrationServer, port: integrationPort } =
    await startServer(mockIntegrationApp);

  config.INTEGRATION_SERVICE_URL = `http://127.0.0.1:${integrationPort}`;

  const { server: gatewayServer, url: gatewayUrl } = await startServer(app);

  try {
    const res = await fetch(`${gatewayUrl}/api/v1/integrations`, {
      method: "GET",
      headers: {
        "x-correlation-id": "corr-integration-proxy-test",
        Authorization: "Bearer mock_token",
      },
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(downstreamReceived);
    assert.equal(downstreamReceived.path, "/api/v1/integrations");
    assert.equal(
      downstreamReceived.headers["x-correlation-id"],
      "corr-integration-proxy-test",
    );
  } finally {
    await stopServer(gatewayServer);
    await stopServer(integrationServer);
  }
});

test("Gateway Logger Redacts Sensitive Data", () => {
  const input = {
    email: "user@example.com",
    password: "super_secret_password",
    token: "jwt_token_value",
    nested: {
      refreshToken: "refresh_value",
      safe: "public_value",
    },
  };

  const redacted = redactSecrets(input);
  assert.equal(redacted.password, "[REDACTED]");
  assert.equal(redacted.token, "[REDACTED]");
  assert.equal(redacted.nested.refreshToken, "[REDACTED]");
  assert.equal(redacted.nested.safe, "public_value");
});
