import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";

import { config } from "./config/index.js";
import AppError from "./utils/appError.js";
import { logger, defaultLogMeta } from "./utils/logger.js";
import { isAuth } from "./middlewares/is-auth.middleware.js";
import { apiRateLimiter, authRateLimiter } from "./middlewares/rate-limit.middleware.js";
import { correlationMiddleware } from "./middlewares/correlation.middleware.js";
import { requestResponseLogger } from "./middlewares/requestResponseLogger.middleware.js";
import {
  authProxy,
  tenantProxy,
  tenantInviteProxy,
} from "./routes/authProxy.route.js";
import { activityProxy } from "./routes/activityProxy.route.js";
import { integrationProxy } from "./routes/integrationProxy.route.js";
import { challengeProxy } from "./routes/challengeProxy.route.js";
import { analyticsProxy } from "./routes/analyticsProxy.route.js";
import { recommendationProxy } from "./routes/recommendationProxy.route.js";

const app = express();

app.set("trust proxy", 1);
app.use(apiRateLimiter);
app.use(correlationMiddleware);

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    service: config.SERVICE_NAME,
    status: "UP",
  });
});

app.use(requestResponseLogger);

app.use("/api/v1/auth", authProxy);
app.use("/api/v1/tenants", isAuth, tenantProxy);
app.use("/api/v1/tenant-invites/accept", authRateLimiter);
app.use("/api/v1/tenant-invites", isAuth, tenantInviteProxy);
app.use("/api/v1/activities", isAuth, activityProxy);
app.use("/api/v1/integrations", integrationProxy);
app.use("/api/v1/challenges", isAuth, challengeProxy);
app.use("/api/v1/challenge-invites", isAuth, challengeProxy);

const allowRecommendationRoutes = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const path = req.path;
  const method = req.method;
  const isAllowed =
    (method === "GET" && (path === "/" || /^\/[^/]+$/.test(path))) ||
    (method === "POST" &&
      (path === "/refresh" || /^\/[^/]+\/(apply|dismiss)$/.test(path)));

  if (!isAllowed) {
    next(
      new AppError(
        `Cannot find ${req.originalUrl} on this server`,
        404,
        "ROUTE_NOT_FOUND",
      ),
    );
    return;
  }
  next();
};

app.use("/api/v1/analytics", isAuth, analyticsProxy);
app.use(
  "/api/v1/recommendations",
  allowRecommendationRoutes,
  isAuth,
  recommendationProxy,
);

app.use((req: Request, _res: Response, next: NextFunction) => {
  const error = new AppError(
    `Cannot find ${req.originalUrl} on this server`,
    404,
    "ROUTE_NOT_FOUND",
  );
  next(error);
});

interface HttpErrorLike {
  statusCode?: number;
  message?: string;
  errorCode?: string;
}

app.use((error: HttpErrorLike, req: Request, res: Response, _next: NextFunction) => {
  const statusCode = error.statusCode || 500;
  const errorMessage = error.message || "Internal Server Error";
  const errorCode = error.errorCode || "INTERNAL_SERVER_ERROR";

  logger.error({
    ...defaultLogMeta(req),
    message: errorMessage,
    statusCode,
    errorCode,
  });

  res.status(statusCode).json({
    success: false,
    message: errorMessage,
    errorCode,
  });
});

export { app };
export default app;
