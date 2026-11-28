import type { Request, Response } from "express";
import type { ClientRequest } from "node:http";
import type { Socket } from "node:net";
import { createProxyMiddleware } from "http-proxy-middleware";

import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import discovery from "../clients/consul.client.js";

function createUserServiceProxy(subPath = "") {
  return createProxyMiddleware<Request, Response>({
    target: config.USER_SERVICE_URL,
    router: async (req) => {
      try {
        const instance = await discovery.getNextAvailableInstance(
          config.USER_SERVICE_NAME,
        );

        if (instance) {
          logger.info({
            correlationId: req.correlationId,
            serviceName: config.USER_SERVICE_NAME,
            targetHost: instance.address,
            targetPort: instance.port,
            message: `Service Discovery: ${config.USER_SERVICE_NAME}, ${instance.address}, ${instance.port}  instance selected via Consul`,
          });

          return `http://${instance.address}:${instance.port}`;
        }
      } catch (discoveryError) {
        logger.warn({
          correlationId: req.correlationId,
          message: `Consul service discovery lookup failed: ${discoveryError instanceof Error ? discoveryError.message : String(discoveryError)}. Falling back to default URL.`,
        });
      }

      if (config.USER_SERVICE_URL) {
        logger.info({
          correlationId: req.correlationId,
          serviceName: config.USER_SERVICE_NAME,
          targetUrl: config.USER_SERVICE_URL,
          message: `Service Discovery: Using fallback ${config.USER_SERVICE_NAME} URL: ${config.USER_SERVICE_URL}`,
        });
        return config.USER_SERVICE_URL;
      }

      logger.warn({
        correlationId: req.correlationId,
        message: `No healthy '${config.USER_SERVICE_NAME}' instances found and no fallback configured.`,
      });

      throw new AppError(
        "Service is currently unavailable",
        503,
        "SERVICE_UNAVAILABLE",
      );
    },

    changeOrigin: true,
    pathRewrite: { "^": `/api/v1/${config.USER_SERVICE_NAME}${subPath}` },
    on: {
      proxyReq: (proxyReq: ClientRequest, req: Request) => {
        logger.info({
          correlationId: req.correlationId,
          method: req.method,
          path: req.originalUrl || req.url,
          message: `Gateway forwarding request... Target service: ${config.USER_SERVICE_NAME}`,
        });

        if (config.INTERNAL_SECRET) {
          proxyReq.setHeader("x-internal-secret", config.INTERNAL_SECRET);
        }
        if (req.correlationId) {
          proxyReq.setHeader("x-correlation-id", req.correlationId);
        }
      },
      error: (err: Error, req: Request, res: Response | Socket) => {
        logger.error({
          message: `[Proxy Error]: ${err.message || String(err)}`,
          statusCode: 502,
          correlationId: req.correlationId,
          method: req.method,
          path: req.originalUrl || req.url,
        });

        if ("headersSent" in res && !res.headersSent) {
          res.status(502).json({
            success: false,
            message: `Gateway failed to reach the downstream service: ${config.USER_SERVICE_NAME}`,
            errorCode: "PROXY_CLUSTER_ERROR",
          });
        }
      },
    },
  });
}

export const authProxy = createUserServiceProxy();
export const tenantProxy = createUserServiceProxy("/tenants");
export const tenantInviteProxy = createUserServiceProxy("/tenant-invites");
