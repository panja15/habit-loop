import express from "express";

import discovery from "./clients/consul.client.js";
import { config } from "./config/index.js";
import AppError from "./utils/appError.js";
import { logger, buildLogMeta } from "./utils/logger.js";
import { sequelize } from "./models/index.js";
import { connectDB, syncDB } from "./config/db.js";
import {
  correlationIdMiddleware,
  requestResponseLogger,
} from "./middlewares/correlationId.middleware.js";

import authRoutes from "./routes/auth.route.js";
import tenantRoutes from "./routes/tenant.route.js";

const app = express();

app.use(express.json());
app.use(correlationIdMiddleware);
app.use(requestResponseLogger);

app.get("/health", async (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/v1/user-service", authRoutes);
app.use("/api/v1/user-service", tenantRoutes);

app.use((req, res, next) => {
  const error = new AppError(
    `Cannot find ${req.originalUrl} on this server`,
    404,
    "ROUTE_NOT_FOUND",
  );
  next(error);
});

app.use((error, req, res, next) => {
  let statusCode = error.statusCode || 500;
  let errorMessage = error.message || "Internal Server Error";
  let errorCode = error.errorCode || "INTERNAL_SERVER_ERROR";

  if (error.name === "SequelizeUniqueConstraintError") {
    statusCode = 409;
    errorMessage = "Resource already exists or duplicate entry";
    errorCode = "DUPLICATE_ENTRY";
  } else if (
    error.name === "SequelizeValidationError" ||
    error.name === "ZodError"
  ) {
    statusCode = 400;
    errorMessage = error.errors?.[0]?.message || "Validation error";
    errorCode = "VALIDATION_ERROR";
  }

  logger.error({
    ...buildLogMeta(req),
    message: errorMessage,
    statusCode: statusCode,
    errorCode: errorCode,
  });

  res.status(statusCode).json({
    success: false,
    message: errorMessage,
    errorCode: errorCode,
  });
});

export const startServer = async () => {
  try {
    await connectDB();

    if (config.NODE_ENV === "development") {
      await syncDB();
    }

    const server = app.listen(config.PORT, async () => {
      logger.info({
        message: `${config.SERVICE_NAME} - ${config.NODE_ENV} - is online on port ${config.PORT}`,
        statusCode: 202,
      });

      // Consul discovery registration if needed
      const randomId = Math.floor(1000 + Math.random() * 9000);
      await discovery.registerService({
        name: config.SERVICE_NAME,
        id: `${config.SERVICE_NAME}-${config.PORT}-${randomId}`,
        address: config.SERVICE_HOST,
        port: config.PORT,
      });
    });

    return server;
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Fatal error starting server: ${error.message}`,
    });
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export default app;
export { app };
