import { app } from "./app.js";
import { config } from "./config/index.js";
import { logger, defaultLogMeta } from "./utils/logger.js";
import discovery from "./clients/consul.client.js";

const server = app.listen(config.PORT, async () => {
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
      message: `Failed to register ${config.SERVICE_NAME} with Consul: ${consulErr instanceof Error ? consulErr.message : String(consulErr)}. Running in standalone mode.`,
    });
  }

  logger.info({
    ...defaultLogMeta({}),
    message: `${config.SERVICE_NAME} - ${config.NODE_ENV} - is running on port ${config.PORT}`,
    statusCode: 200,
  });
});

export { server };
