import express from "express";
import { config } from "./config/index.js";
import { connectDB, syncDB } from "./models/index.js";
import { registerService, deregisterService } from "./clients/consul.client.js";
import { correlationIdMiddleware, requestResponseLogger } from "./middlewares/correlationId.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import challengeRoutes from "./routes/challenge.route.js";
import inviteRoutes from "./routes/invite.route.js";
import { logger } from "./utils/logger.js";
import { activityConsumer } from "./services/messaging/activityConsumer.js";
import { outboxRelay } from "./services/messaging/outboxRelay.js";
import { buildLogMeta } from "./utils/logger.js";

const app = express();

app.use(express.json());
app.use(correlationIdMiddleware);
app.use(requestResponseLogger);

//  ...buildLogMeta,Health check
app.get("/health", (req, res) => {
  res.status(200).json({ status: "healthy", service: config.SERVICE_NAME });
});

// Routes - Mount both direct and service-prefixed for gateway and tests
app.use("/api/v1/challenge-service/challenges", challengeRoutes);
app.use("/api/v1/challenge-service/challenge-invites", inviteRoutes);

// Error Handler
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
    await syncDB({ alter: true });

    const server = app.listen(config.PORT, async () => {
      try {
        await registerService();
        outboxRelay.start();
        activityConsumer.connectAndConsume().catch(() => { });

        logger.info({
          ...buildLogMeta,
          statusCode: 200,
          message: `${config.SERVICE_NAME} listening on port ${config.PORT}`,
        });
        logger.info({
          ...buildLogMeta,
          message: `Registered ${config.SERVICE_NAME} with Consul discovery`,
        });
      } catch (consulError) {
        logger.warn({
          ...buildLogMeta,
          message: `Consul registration skipped or failed: ${consulError.message}`,
        });
      }
    });

    const shutdown = async () => {
      logger.info({ ...buildLogMeta, message: "Shutting down gracefully..." });
      outboxRelay.stop();
      await activityConsumer.close();
      await deregisterService();
      server.close(() => {
        logger.info({ ...buildLogMeta, message: "Server closed" });
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    logger.error({
      ...buildLogMeta,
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
