import { createProxyMiddleware } from "http-proxy-middleware";
import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import discovery from "../clients/consul.client.js";

export const challengeProxy = createProxyMiddleware({
  target: config.CHALLENGE_SERVICE_URL,
  router: async (req) => {
    try {
      const instance = await discovery.getNextAvailableInstance(
        config.CHALLENGE_SERVICE_NAME
      );

      if (instance) {
        logger.info({
          correlationId: req.correlationId,
          serviceName: config.CHALLENGE_SERVICE_NAME,
          targetHost: instance.address,
          targetPort: instance.port,
          message: `Service Discovery: ${config.CHALLENGE_SERVICE_NAME}, ${instance.address}, ${instance.port} instance selected via Consul`,
        });

        return `http://${instance.address}:${instance.port}`;
      }
    } catch (discoveryError) {
      logger.warn({
        correlationId: req.correlationId,
        message: `Consul service discovery lookup failed for ${config.CHALLENGE_SERVICE_NAME}: ${discoveryError.message}. Falling back to default URL.`,
      });
    }

    if (config.CHALLENGE_SERVICE_URL) {
      logger.info({
        correlationId: req.correlationId,
        serviceName: config.CHALLENGE_SERVICE_NAME,
        targetUrl: config.CHALLENGE_SERVICE_URL,
        message: `Service Discovery: Using fallback ${config.CHALLENGE_SERVICE_NAME} URL: ${config.CHALLENGE_SERVICE_URL}`,
      });
      return config.CHALLENGE_SERVICE_URL;
    }

    throw new AppError(
      "Service is currently unavailable",
      503,
      "SERVICE_UNAVAILABLE"
    );
  },
  changeOrigin: true,
  on: {
    proxyReq: (proxyReq, req, res) => {
      if (req.correlationId) {
        proxyReq.setHeader("x-correlation-id", req.correlationId);
      }
      if (req.user) {
        proxyReq.setHeader("x-user-id", req.user.userId || "");
        proxyReq.setHeader("x-tenant-id", req.user.tenantId || "");
        proxyReq.setHeader("x-user-role", req.user.role || "");
      }
    },
    error: (err, req, res) => {
      logger.error({
        correlationId: req.correlationId,
        serviceName: config.CHALLENGE_SERVICE_NAME,
        message: `Proxy Error: ${err.message}`,
      });
      if (!res.headersSent) {
        res.status(503).json({
          status: "error",
          errorCode: "SERVICE_UNAVAILABLE",
          message: `${config.CHALLENGE_SERVICE_NAME} is unavailable`,
        });
      }
    },
  },
});
