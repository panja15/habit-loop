import express from "express";

import { config } from "./config/index.js";
import AppError from "./utils/appError.js";
import { logger, defaultLogMeta } from "./utils/logger.js";
import discovery from "./clients/consul.client.js";
import { isAuth } from "./middlewares/is-auth.middleware.js";
import { apiRateLimiter } from "./middlewares/rate-limit.middleware.js";
import { correlationMiddleware } from "./middlewares/correlation.middleware.js";
import { requestResponseLogger } from "./middlewares/requestResponseLogger.middleware.js";
import { authProxy } from "./routes/authProxy.route.js";
import { activityProxy } from "./routes/activityProxy.route.js";
import { integrationProxy } from "./routes/integrationProxy.route.js";
import { challengeProxy } from "./routes/challengeProxy.route.js";
import { analyticsProxy } from "./routes/analyticsProxy.route.js";
import { recommendationProxy } from "./routes/recommendationProxy.route.js";

const app = express();

app.set("trust proxy", 1);
app.use(apiRateLimiter);
app.use(correlationMiddleware);

app.get("/health", (req, res, next) => {
  res.status(200).json({
    service: config.SERVICE_NAME,
    status: "UP",
  });
});

app.use(requestResponseLogger);

app.use("/api/v1/auth", authProxy);
app.use("/api/v1/activities", isAuth, activityProxy);
app.use("/api/v1/integrations", integrationProxy);
app.use("/api/v1/challenges", isAuth, challengeProxy);
app.use("/api/v1/challenge-invites", isAuth, challengeProxy);
const allowRecommendationRoutes = (req, res, next) => {
  const path = req.path;
  const method = req.method;
  const isAllowed =
    (method === "GET" && (path === "/" || /^\/[^/]+$/.test(path))) ||
    (method === "POST" &&
      (path === "/refresh" || /^\/[^/]+\/(apply|dismiss)$/.test(path)));

  if (!isAllowed) {
    return next(
      new AppError(
        `Cannot find ${req.originalUrl} on this server`,
        404,
        "ROUTE_NOT_FOUND",
      ),
    );
  }
  return next();
};

app.use("/api/v1/analytics", isAuth, analyticsProxy);
app.use(
  "/api/v1/recommendations",
  allowRecommendationRoutes,
  isAuth,
  recommendationProxy,
);

app.use((req, res, next) => {
  const error = new AppError(
    `Cannot find ${req.originalUrl} on this server`,
    404,
    "ROUTE_NOT_FOUND",
  );
  next(error);
});

app.use((error, req, res, next) => {
  const statusCode = error.statusCode || 500;
  const errorMessage = error.message || "Internal Server Error";
  const errorCode = error.errorCode || "INTERNAL_SERVER_ERROR";

  logger.error({
    ...defaultLogMeta(req),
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

let server = null;
if (process.env.NODE_ENV !== "test") {
  server = app.listen(config.PORT, async () => {
    try {
      await discovery.registerService({
        name: config.SERVICE_NAME,
        id: `${config.SERVICE_NAME}-${config.PORT}`,
        address: config.SERVICE_HOST,
        port: config.PORT,
      });
      logger.info({
        ...defaultLogMeta({}),
        message: `Registered ${config.SERVICE_NAME} with Consul discovery`,
      });
    } catch (consulErr) {
      logger.warn({
        ...defaultLogMeta({}),
        message: `Failed to register ${config.SERVICE_NAME} with Consul: ${consulErr.message}. Running in standalone mode.`,
      });
    }

    logger.info({
      ...defaultLogMeta({}),
      message: `${config.SERVICE_NAME} - ${config.NODE_ENV} - is running on port ${config.PORT}`,
      statusCode: 200,
    });
  });
}

export { app, server };
export default app;
