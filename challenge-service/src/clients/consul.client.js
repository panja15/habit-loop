import Consul from "consul";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

const consul = new Consul({
  host: config.DISCOVERY_SERVICE_HOST,
  port: config.DISCOVERY_SERVICE_PORT,
  promisify: true,
});

export const registerService = async () => {
  const serviceId = `${config.SERVICE_NAME}-${config.PORT}`;

  const check = {
    name: `${config.SERVICE_NAME}-health-check`,
    http: `http://${config.SERVICE_HOST}:${config.PORT}/health`,
    interval: config.HEALTH_CHECK_INTERVAL,
    timeout: "5s",
    deregistercriticalserviceafter: "1m",
  };

  try {
    await consul.agent.service.register({
      id: serviceId,
      name: config.SERVICE_NAME,
      address: config.SERVICE_HOST,
      port: config.PORT,
      check,
      tags: [config.SERVICE_NAME, config.NODE_ENV],
    });

    logger.info({
      statusCode: 200,
      message: `Registered with Consul as ${serviceId}`,
    });
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Consul registration failed: ${error.message}`,
    });
  }
};

export const deregisterService = async () => {
  const serviceId = `${config.SERVICE_NAME}-${config.PORT}`;

  try {
    await consul.agent.service.deregister(serviceId);
    logger.info({
      statusCode: 200,
      message: `Deregistered ${serviceId} from Consul`,
    });
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Consul deregistration failed: ${error.message}`,
    });
  }
};

export default consul;
