import Consul from "consul";

import { config } from "../config/index.js";

export interface RegisterServiceParams {
  name: string;
  id: string;
  address: string;
  port: number;
  tags?: string[];
}

export interface DiscoveredInstance {
  id: string;
  address: string;
  port: number;
}

interface ConsulHealthEntry {
  Service?: {
    ID?: string;
    Address?: string;
    Port?: number;
  };
}

class ServiceDiscovery {
  private readonly consul: Consul;
  private readonly rrCounters: Record<string, number>;

  constructor(
    consulHost: string = config.DISCOVERY_SERVICE_HOST,
    consulPort: string = config.DISCOVERY_SERVICE_PORT,
  ) {
    this.consul = new Consul({
      host: consulHost,
      port: Number(consulPort),
    });

    this.rrCounters = {};
  }

  // 1. Register a service and configure health checks
  async registerService({
    name,
    id,
    address,
    port,
    tags = [],
  }: RegisterServiceParams): Promise<void> {
    const check = {
      name: `${name}-health`,
      http: `http://${address}:${port}/health`,
      interval: "10s",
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
      console.log(`[Consul] Registered service: ${name} (${id})`);

      const deregister = async (): Promise<void> => {
        console.log(`\n[Consul] Deregistering service: ${id}`);
        await this.consul.agent.service.deregister(id);
        process.exit();
      };

      process.on("SIGINT", () => {
        void deregister();
      });
      process.on("SIGTERM", () => {
        void deregister();
      });
    } catch (error) {
      console.error(`[Consul] Failed to register service ${name}:`, error);
      throw error;
    }
  }

  // 2. Discover all currently healthy instances of a given service
  async discoverService(name: string): Promise<DiscoveredInstance[]> {
    try {
      const raw: unknown = await this.consul.health.service({
        service: name,
        passing: true,
      });

      if (!Array.isArray(raw)) {
        return [];
      }

      return (raw as ConsulHealthEntry[])
        .filter((entry) => entry.Service?.Address && entry.Service?.Port !== undefined)
        .map((entry) => ({
          id: entry.Service?.ID ?? "",
          address: entry.Service?.Address ?? "",
          port: entry.Service?.Port ?? 0,
        }));
    } catch (error) {
      console.error(`[Consul] Discovery failed for ${name}:`, error);
      return [];
    }
  }

  // 3. Get a single healthy instance (Round Robin Load Balancing)
  async getNextAvailableInstance(
    name: string,
  ): Promise<DiscoveredInstance | null> {
    const instances = await this.discoverService(name);

    if (instances.length === 0) {
      return null;
    }

    const currentCounter = this.rrCounters[name] ?? 0;
    const instance = instances[currentCounter % instances.length] ?? null;
    this.rrCounters[name] = currentCounter + 1;

    return instance;
  }
}

export default new ServiceDiscovery();
