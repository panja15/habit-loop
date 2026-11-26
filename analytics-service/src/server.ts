import { app } from "./app.js";
import { config } from "./config/index.js";
import { logger } from "./utils/logger.js";
import { consulClient } from "./clients/consul.client.js";
import { rabbitMQConsumer } from "./clients/rabbitmq.client.js";
import { ensureAnalyticsTable } from "./scripts/init-dynamodb.js";

const PORT = config.PORT;

const startServer = async () => {
  try {
    // 1. Ensure DynamoDB table exists
    await ensureAnalyticsTable();

    // 2. Start RabbitMQ consumer
    await rabbitMQConsumer.connect();

    // 3. Start Express server
    const server = app.listen(PORT, async () => {
      logger.info({
        message: `[Analytics Service] Server listening on port ${PORT}`,
      });

      // 4. Register with Consul
      await consulClient.registerService({
        name: config.SERVICE_NAME,
        id: `${config.SERVICE_NAME}-${PORT}`,
        address: config.SERVICE_HOST,
        port: PORT,
        tags: ["analytics", "dynamodb", "events"],
      });
    });

    const shutdown = async () => {
      logger.info({ message: "[Analytics Service] Shutting down gracefully..." });
      await rabbitMQConsumer.close();
      server.close(() => {
        logger.info({ message: "[Analytics Service] HTTP server closed." });
        process.exit(0);
      });
    };

    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
  } catch (error: any) {
    logger.error({
      message: "[Analytics Service] Failed to start server",
      error: error.message,
    });
    process.exit(1);
  }
};

startServer();
