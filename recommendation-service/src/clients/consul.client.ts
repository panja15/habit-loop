import Consul from "consul";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

export interface RegisterOptions {
  name: string;
  id: string;
  address: string;
  port: number;
  tags?: string[];
}

export class ServiceDiscovery {
  private readonly consul: Consul;

  constructor(
    consulHost: string = config.DISCOVERY_SERVICE_HOST,
    consulPort: string = config.DISCOVERY_SERVICE_PORT,
  ) {
    this.consul = new Consul({
      host: consulHost,
      port: Number(consulPort),
    });
  }

  async registerService({
    name,
    id,
    address,
    port,
    tags = [],
  }: RegisterOptions): Promise<void> {
    const check = {
      name: `${name}-health`,
      http: `http://${address}:${port}/health`,
      interval: config.HEALTH_CHECK_INTERVAL || "10s",
      timeout: "5s",
      deregistercriticalserviceafter: "1m",
    };

    try {
      await this.consul.agent.service.register({
        name,
        id,
        address,
        port,
        tags,
        check,
      });

      logger.info({
        message: `[Consul] Registered service: ${name} (${id})`,
        statusCode: 200,
      });

      const deregister = async (): Promise<void> => {
        try {
          logger.info({
            message: `[Consul] Deregistering service: ${id}`,
            statusCode: 200,
          });
          await this.consul.agent.service.deregister(id);
        } catch (err) {
          logger.error({
            message: `[Consul] Deregister failed for ${id}`,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      };

      process.once("SIGTERM", () => {
        void deregister();
      });
      process.once("SIGINT", () => {
        void deregister();
      });
    } catch (error) {
      logger.error({
        message: `[Consul] Failed to register service: ${name}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async deregisterService(id: string): Promise<void> {
    try {
      await this.consul.agent.service.deregister(id);
      logger.info({
        message: `[Consul] Deregistered service: ${id}`,
      });
    } catch (error) {
      logger.error({
        message: `[Consul] Error deregistering service: ${id}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export const consulClient = new ServiceDiscovery();
