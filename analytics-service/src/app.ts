import express from "express";
import { correlationId } from "./middlewares/correlationId.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import analyticsRoutes from "./routes/analytics.route.js";

export const app = express();

app.use(express.json());
app.use(correlationId);

// Health check endpoint (for Consul & Docker)
app.get("/health", (req, res) => {
  res.status(200).json({ status: "UP", service: "analytics-service" });
});

// Analytics endpoints
app.use("/api/v1/analytics", analyticsRoutes);

// Error handler
app.use(errorHandler);
