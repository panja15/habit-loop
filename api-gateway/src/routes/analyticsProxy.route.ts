import type { Request, Response } from "express";
import type { ClientRequest, IncomingMessage } from "node:http";
import type { Socket } from "node:net";
import { createProxyMiddleware } from "http-proxy-middleware";

import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import discovery from "../clients/consul.client.js";

export const analyticsProxy = createProxyMiddleware<Request, Response>({
  target: config.ANALYTICS_SERVICE_URL,
  router: async (req) => {
    try {
      const instance = await discovery.getNextAvailableInstance(
        config.ANALYTICS_SERVICE_NAME,
      );

      if (instance) {
        logger.info({
          correlationId: req.correlationId,
          serviceName: config.ANALYTICS_SERVICE_NAME,
          targetHost: instance.address,
          targetPort: instance.port,
          message: `Service Discovery: ${config.ANALYTICS_SERVICE_NAME}, ${instance.address}, ${instance.port} instance selected via Consul`,
        });

        return `http://${instance.address}:${instance.port}`;
      }
    } catch (discoveryError) {
      logger.warn({
        correlationId: req.correlationId,
        message: `Consul service discovery lookup failed for ${config.ANALYTICS_SERVICE_NAME}: ${discoveryError instanceof Error ? discoveryError.message : String(discoveryError)}. Falling back to default URL.`,
      });
    }

    if (config.ANALYTICS_SERVICE_URL) {
      logger.info({
        correlationId: req.correlationId,
        serviceName: config.ANALYTICS_SERVICE_NAME,
        targetUrl: config.ANALYTICS_SERVICE_URL,
        message: `Service Discovery: Using fallback ${config.ANALYTICS_SERVICE_NAME} URL: ${config.ANALYTICS_SERVICE_URL}`,
      });
      return config.ANALYTICS_SERVICE_URL;
    }

    logger.warn({
      correlationId: req.correlationId,
      message: `No healthy '${config.ANALYTICS_SERVICE_NAME}' instances found and no fallback configured.`,
    });

    throw new AppError(
      "Service is currently unavailable",
      503,
      "SERVICE_UNAVAILABLE",
    );
  },
  changeOrigin: true,
  pathRewrite: (_path, req) => req.originalUrl || `/api/v1/analytics${_path}`,
  on: {
    proxyReq: (proxyReq: ClientRequest, req: Request) => {
      if (req.correlationId) {
        proxyReq.setHeader("x-correlation-id", req.correlationId);
      }
      if (req.user) {
        proxyReq.setHeader("x-user-id", req.user.sub || req.user.id || "");
        proxyReq.setHeader("x-tenant-id", req.user.tenantId || "");
        proxyReq.setHeader("x-user-role", req.user.role || "");
      }
      logger.info({
        correlationId: req.correlationId,
        method: req.method,
        path: req.originalUrl,
        target: `${proxyReq.protocol}//${proxyReq.host}${proxyReq.path}`,
        message: `[API Gateway] Forwarding ${req.method} ${req.originalUrl} to Analytics Service`,
      });
    },
    proxyRes: (proxyRes: IncomingMessage, req: Request) => {
      logger.info({
        correlationId: req.correlationId,
        method: req.method,
        path: req.originalUrl,
        statusCode: proxyRes.statusCode,
        message: `[API Gateway] Response from Analytics Service: ${proxyRes.statusCode}`,
      });
    },
    error: (err: Error, req: Request, res: Response | Socket) => {
      logger.error({
        correlationId: req?.correlationId,
        method: req?.method,
        path: req?.originalUrl,
        error: err.message,
        message: `[API Gateway] Proxy error communicating with Analytics Service`,
      });
      if ("headersSent" in res && !res.headersSent) {
        res.status(502).json({
          success: false,
          message: "Bad Gateway: unable to connect to upstream service",
          errorCode: "BAD_GATEWAY",
        });
      }
    },
  },
});
