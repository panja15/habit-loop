import express, { type Request, type Response } from "express";
import { checkDBHealth } from "./config/db.js";
import { correlationIdMiddleware } from "./middlewares/correlationId.middleware.js";
import {
  notFoundHandler,
  errorHandler,
} from "./middlewares/error.middleware.js";
import recommendationRoutes from "./routes/recommendation.route.js";

export type BrokerStatusProvider = () => "up" | "down";

let getBrokerStatus: BrokerStatusProvider = () => "down";

export function setBrokerStatusProvider(provider: BrokerStatusProvider): void {
  getBrokerStatus = provider;
}

export const app = express();

app.use(express.json({ limit: "100kb" }));
app.use(correlationIdMiddleware);

app.get("/health", async (_req: Request, res: Response) => {
  const dbStatus = await checkDBHealth();
  const brokerStatus = getBrokerStatus();
  const healthy = dbStatus === "up";
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "UP" : "DEGRADED",
    service: "recommendation-service",
    dependencies: {
      database: dbStatus,
      rabbitmq: brokerStatus,
    },
  });
});

app.use("/api/v1/recommendations", recommendationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
