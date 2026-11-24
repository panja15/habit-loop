import express from "express";
import { config } from "./config/index.js";
import { connectDB, syncDB } from "./models/index.js";
import { registerService, deregisterService } from "./clients/consul.client.js";
import { correlationIdMiddleware } from "./middlewares/correlationId.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import challengeRoutes from "./routes/challenge.route.js";
import inviteRoutes from "./routes/invite.route.js";
import { logger } from "./utils/logger.js";
import { activityConsumer } from "./services/messaging/activityConsumer.js";
import { outboxRelay } from "./services/messaging/outboxRelay.js";

const app = express();

app.use(express.json());
app.use(correlationIdMiddleware);

// Logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  logger.info({
    correlationId: req.correlationId,
    statusCode: null,
    method: req.method,
    path: req.originalUrl || req.url,
    durationMs: null,
    userId: req.user?.userId || null,
    tenantId: req.user?.tenantId || null,
    message: `REQUEST APIOperation: ${req.method} ${req.originalUrl || req.url}`,
  });

  res.on("finish", () => {
    const duration = Date.now() - start;
    logger.info({
      correlationId: req.correlationId,
      statusCode: res.statusCode,
      method: req.method,
      path: req.originalUrl || req.url,
      durationMs: duration,
      userId: req.user?.userId || null,
      tenantId: req.user?.tenantId || null,
      message: `RESPONSE APIOperation: ${req.method} ${req.originalUrl || req.url} completed with status ${res.statusCode} in ${duration}ms`,
    });
  });

  next();
});

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({ status: "healthy", service: config.SERVICE_NAME });
});

// Routes - Mount both direct and service-prefixed for gateway and tests
app.use("/api/v1/challenges", challengeRoutes);
app.use("/api/v1/challenge-invites", inviteRoutes);

app.use("/api/v1/challenge-service/challenges", challengeRoutes);
app.use("/api/v1/challenge-service/challenge-invites", inviteRoutes);

// Error Handler
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
    await syncDB({ alter: true });

    const server = app.listen(config.PORT, async () => {
      logger.info({
        statusCode: 200,
        message: `${config.SERVICE_NAME} listening on port ${config.PORT}`,
      });

      if (process.env.NODE_ENV !== "test") {
        await registerService();
        outboxRelay.start();
        activityConsumer.connectAndConsume().catch(() => {});
      }
    });

    const shutdown = async () => {
      logger.info({ message: "Shutting down gracefully..." });
      outboxRelay.stop();
      await activityConsumer.close();
      await deregisterService();
      server.close(() => {
        logger.info({ message: "Server closed" });
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Failed to start ${config.SERVICE_NAME}: ${error.message}`,
    });
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export default app;
