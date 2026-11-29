import express from "express";

import discovery from "./clients/consul.client.js";
import { config } from "./config/index.js";
import { connectDB, syncDB, sequelize } from "./config/db.js";
import AppError from "./utils/appError.js";
import { logger, buildLogMeta } from "./utils/logger.js";
import {
  correlationIdMiddleware,
  requestResponseLogger,
} from "./middlewares/correlationId.middleware.js";
import integrationRoutes from "./routes/integration.route.js";
import webhookRoutes from "./routes/webhook.route.js";
import { outboxRelay } from "./services/outbox-relay.service.js";

const app = express();

app.use(correlationIdMiddleware);

// Webhook raw-body preservation before JSON parsing
const webhookMiddleware = [
  express.raw({ type: "*/*", limit: "64kb" }),
  (req, res, next) => {
    req.rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(req.body || "");
    try {
      req.body = JSON.parse(req.rawBody.toString("utf8"));
    } catch {
      // Leave req.body as is if not valid JSON
    }
    next();
  },
  webhookRoutes,
];

app.use("/api/v1/integrations/webhooks", ...webhookMiddleware);
app.use("/api/v1/integration-service/webhooks", ...webhookMiddleware);

// Standard JSON parser for other endpoints
app.use(express.json({ limit: "100kb" }));
app.use(requestResponseLogger);

// Health check endpoint
app.get("/health", async (req, res) => {
  res.status(200).json({
    status: "ok",
    service: config.SERVICE_NAME,
  });
});

// Mount integration CRUD & link routes (supports both /api/v1/integrations and gateway proxy prefix)
app.use("/api/v1/integrations", integrationRoutes);
app.use("/api/v1/integration-service", integrationRoutes);

// 404 handler
app.use((req, res, next) => {
  const error = new AppError(
    `Cannot find ${req.originalUrl} on this server`,
    404,
    "ROUTE_NOT_FOUND",
  );
  next(error);
});

// Global error handler
app.use((error, req, res, next) => {
  let statusCode = error.statusCode || 500;
  let errorMessage = error.message || "Internal Server Error";
  let errorCode = error.errorCode || "INTERNAL_SERVER_ERROR";

  if (error.name === "SequelizeValidationError") {
    statusCode = 400;
    errorMessage = error.errors.map((e) => e.message).join(", ");
    errorCode = "VALIDATION_ERROR";
  } else if (error.name === "SequelizeUniqueConstraintError") {
    statusCode = 409;
    errorMessage = "A record with this unique identifier already exists";
    errorCode = "DUPLICATE_ENTRY";
  } else if (error.name === "SequelizeDatabaseError") {
    statusCode = 500;
    errorMessage = "A database error occurred while processing your request";
    errorCode = "DATABASE_ERROR";
  }

  logger.error({
    ...buildLogMeta(req),
    statusCode,
    errorCode,
    message: errorMessage,
  });

  res.status(statusCode).json({
    success: false,
    message: errorMessage,
    errorCode,
  });
});

let server = null;
if (process.env.NODE_ENV !== "test") {
  const startServer = async () => {
    try {
      await connectDB();
      await syncDB();
      outboxRelay.start();

      server = app.listen(config.PORT, async () => {
        logger.info({
          ...buildLogMeta({}),
          statusCode: 200,
          message: `${config.SERVICE_NAME} running on port ${config.PORT} [${config.NODE_ENV}]`,
        });

        try {
          await discovery.registerService({
            name: config.SERVICE_NAME,
            id: `${config.SERVICE_NAME}-${config.PORT}`,
            address: config.SERVICE_HOST,
            port: config.PORT,
          });
        } catch (consulError) {
          logger.warn({
            ...buildLogMeta({}),
            statusCode: 503,
            message: `Consul registration skipped or failed: ${consulError.message}`,
          });
        }
      });
    } catch (error) {
      logger.error({
        ...buildLogMeta({}),
        statusCode: 500,
        message: `Failed to start server: ${error.message}`,
      });
      process.exit(1);
    }
  };

  startServer();
}

const gracefulShutdown = async (signal) => {
  logger.info({
    ...buildLogMeta({}),
    message: `Received ${signal}. Performing graceful shutdown...`,
  });

  outboxRelay.stop();

  if (server) {
    server.close(async () => {
      logger.info({
        ...buildLogMeta({}),
        message: "HTTP server closed.",
      });

      try {
        await discovery.deregisterService(
          `${config.SERVICE_NAME}-${config.PORT}`,
        );
      } catch (err) {
        logger.warn({
          ...buildLogMeta({}),
          message: `Consul deregistration failed: ${err.message}`,
        });
      }

      try {
        await sequelize.close();
        logger.info({
          ...buildLogMeta({}),
          message: "Database connections closed.",
        });
      } catch (err) {
        logger.error({
          ...buildLogMeta({}),
          message: `Error closing database connections: ${err.message}`,
        });
      }

      process.exit(0);
    });

    setTimeout(() => {
      logger.error({
        ...buildLogMeta({}),
        message: "Graceful shutdown timeout exceeded. Forcefully exiting.",
      });
      process.exit(1);
    }, 10000);
  } else {
    process.exit(0);
  }
};

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

export { app };
export default app;
