import express from "express";

import discovery from "./clients/consul.client.js";
import { config } from "./config/index.js";
import sequelize, { connectDB, syncDB } from "./config/db.js";
import AppError from "./utils/appError.js";
import { logger, buildLogMeta } from "./utils/logger.js";
import {
  correlationIdMiddleware,
  requestResponseLogger,
} from "./middlewares/correlationId.middleware.js";
import activityRoutes from "./routes/activity.route.js";

const app = express();

app.use(express.json({ limit: "100kb" }));
app.use(correlationIdMiddleware);
app.use(requestResponseLogger);

// Health check endpoint
app.get("/health", async (req, res) => {
  try {
    await sequelize.authenticate();
    res.status(200).json({
      status: "ok",
      service: config.SERVICE_NAME,
      database: "connected",
    });
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: 503,
      message: `Health check failed: database unreachable`,
    });
    res.status(503).json({
      status: "error",
      service: config.SERVICE_NAME,
      database: "disconnected",
    });
  }
});

// Mount activity routes
app.use("/api/v1/activities", activityRoutes);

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
          logger.info({
            ...buildLogMeta({}),
            message: `Registered ${config.SERVICE_NAME} with Consul discovery`,
          });
        } catch (consulError) {
          logger.warn({
            ...buildLogMeta({}),
            message: `Consul registration skipped or failed: ${consulError.message}`,
          });
        }
      });
    } catch (error) {
      logger.error({
        ...buildLogMeta({}),
        statusCode: 500,
        message: `Failed to initialize server: ${error.message}`,
      });
      process.exit(1);
    }
  };

  startServer();
}

export { app, server };
