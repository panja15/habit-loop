import { app, setBrokerStatusProvider } from "./app.js";
import { config } from "./config/index.js";
import { connectDB, syncDB, sequelize } from "./models/index.js";
import { consulClient } from "./clients/consul.client.js";
import { activityConsumer } from "./services/messaging/activityConsumer.js";
import { logger } from "./utils/logger.js";

const PORT = config.PORT;

const startServer = async (): Promise<void> => {
  try {
    await connectDB();
    await syncDB();

    setBrokerStatusProvider(() => activityConsumer.getStatus());
    void activityConsumer.connect();

    const server = app.listen(PORT, () => {
      logger.info({
        message: `[Recommendation Service] Server listening on port ${PORT} [${config.NODE_ENV}]`,
      });

      void consulClient.registerService({
        name: config.SERVICE_NAME,
        id: `${config.SERVICE_NAME}-${PORT}`,
        address: config.SERVICE_HOST,
        port: PORT,
        tags: ["recommendations", "postgres", "events"],
      });
    });

    const shutdown = async (signal: string): Promise<void> => {
      logger.info({
        message: `[Recommendation Service] Received ${signal}. Shutting down gracefully...`,
      });
      await activityConsumer.stop();
      server.close(async () => {
        logger.info({ message: "[Recommendation Service] HTTP server closed." });
        try {
          await sequelize.close();
          logger.info({
            message: "[Recommendation Service] Database connection closed.",
          });
        } catch (err) {
          logger.error({
            message: "[Recommendation Service] Error closing database",
            error: err instanceof Error ? err.message : String(err),
          });
        }
        process.exit(0);
      });
    };

    process.on("SIGTERM", () => {
      void shutdown("SIGTERM");
    });
    process.on("SIGINT", () => {
      void shutdown("SIGINT");
    });
  } catch (error) {
    logger.error({
      message: "[Recommendation Service] Failed to start server",
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
};

void startServer();
