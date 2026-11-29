import Consul from "consul";

import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

class ServiceDiscovery {
  constructor(
    consulHost = config.DISCOVERY_SERVICE_HOST,
    consulPort = config.DISCOVERY_SERVICE_PORT,
  ) {
    this.consul = new Consul({
      host: consulHost,
      port: consulPort,
    });

    this.rrCounters = {};
  }

  // 1. Register a service and configure health checks
  async registerService({ name, id, address, port, tags = [] }) {
    const check = {
      http: `http://${address}:${port}/health`,
      interval: config.HEALTH_CHECK_INTERVAL || "10s",
      timeout: "5s",
      deregistercriticalserviceafter: "1m",
    };

    const serviceDetails = {
      name,
      id,
      address,
      port,
      tags,
      check,
    };

    try {
      await this.consul.agent.service.register(serviceDetails);
      logger.info({
        message: `[Consul] Registered service: ${name} (${id})`,
        statusCode: 200,
      });

      // Gracefully deregister on process shutdown
      const deregister = async () => {
        try {
          logger.info({
            message: `[Consul] Deregistering service: ${id}`,
            statusCode: 200,
          });
          await this.consul.agent.service.deregister(id);
        } catch (deregError) {
          logger.error({
            message: `[Consul] Failed to deregister service ${id}: ${deregError.message}`,
            statusCode: 500,
          });
        } finally {
          process.exit();
        }
      };

      process.on("SIGINT", deregister);
      process.on("SIGTERM", deregister);
    } catch (error) {
      logger.error({
        message: `[Consul] Failed to register service ${name}: ${error.message}`,
        statusCode: 500,
      });
      throw error;
    }
  }

  // 2. Discover all currently healthy instances of a given service
  async discoverService(name) {
    try {
      const services = await this.consul.health.service({
        service: name,
        passing: true,
      });

      return services.map((entry) => ({
        id: entry.Service.ID,
        address: entry.Service.Address,
        port: entry.Service.Port,
      }));
    } catch (error) {
      logger.error({
        message: `[Consul] Discovery failed for service ${name}: ${error.message}`,
        statusCode: 500,
      });
      return [];
    }
  }

  // 3. Get a single healthy instance (Round Robin Load Balancing)
  async getNextAvailableInstance(name) {
    try {
      const instances = await this.discoverService(name);

      if (instances.length === 0) {
        return null;
      }

      if (this.rrCounters[name] === undefined) {
        this.rrCounters[name] = 0;
      }

      const instance = instances[this.rrCounters[name] % instances.length];
      this.rrCounters[name]++;

      return instance;
    } catch (error) {
      logger.error({
        message: `[Consul] Failed to select next instance for service ${name}: ${error.message}`,
        statusCode: 500,
      });
      return null;
    }
  }
}

export default new ServiceDiscovery();
