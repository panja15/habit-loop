import type { Request, Response } from "express";
import type { ClientRequest, IncomingMessage } from "node:http";
import type { Socket } from "node:net";
import { createProxyMiddleware } from "http-proxy-middleware";

import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";
import discovery from "../clients/consul.client.js";

export const recommendationProxy = createProxyMiddleware<Request, Response>({
  target: config.RECOMMENDATION_SERVICE_URL,
  router: async (req) => {
    try {
      const instance = await discovery.getNextAvailableInstance(
        config.RECOMMENDATION_SERVICE_NAME,
      );

      if (instance) {
        logger.info({
          correlationId: req.correlationId,
          serviceName: config.RECOMMENDATION_SERVICE_NAME,
          targetHost: instance.address,
          targetPort: instance.port,
          message: `Service Discovery: ${config.RECOMMENDATION_SERVICE_NAME}, ${instance.address}, ${instance.port} instance selected via Consul`,
        });

        return `http://${instance.address}:${instance.port}`;
      }
    } catch (discoveryError) {
      logger.warn({
        correlationId: req.correlationId,
        message: `Consul service discovery lookup failed for ${config.RECOMMENDATION_SERVICE_NAME}: ${discoveryError instanceof Error ? discoveryError.message : String(discoveryError)}. Falling back to default URL.`,
      });
    }

    if (config.RECOMMENDATION_SERVICE_URL) {
      logger.info({
        correlationId: req.correlationId,
        serviceName: config.RECOMMENDATION_SERVICE_NAME,
        targetUrl: config.RECOMMENDATION_SERVICE_URL,
        message: `Service Discovery: Using fallback ${config.RECOMMENDATION_SERVICE_NAME} URL: ${config.RECOMMENDATION_SERVICE_URL}`,
      });
      return config.RECOMMENDATION_SERVICE_URL;
    }

    logger.warn({
      correlationId: req.correlationId,
      message: `No healthy '${config.RECOMMENDATION_SERVICE_NAME}' instances found and no fallback configured.`,
    });

    throw new AppError(
      "Service is currently unavailable",
      503,
      "SERVICE_UNAVAILABLE",
    );
  },
  changeOrigin: true,
  pathRewrite: (path: string) =>
    `/api/v1/recommendations${path === "/" ? "" : path}`,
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
        message: `[API Gateway] Forwarding ${req.method} ${req.originalUrl} to Recommendation Service`,
      });
    },
    proxyRes: (proxyRes: IncomingMessage, req: Request) => {
      logger.info({
        correlationId: req.correlationId,
        method: req.method,
        path: req.originalUrl,
        statusCode: proxyRes.statusCode,
        message: `[API Gateway] Response from Recommendation Service: ${proxyRes.statusCode}`,
      });
    },
    error: (err: Error, req: Request, res: Response | Socket) => {
      logger.error({
        correlationId: req?.correlationId,
        method: req?.method,
        path: req?.originalUrl,
        error: err.message,
        message: `[API Gateway] Proxy error communicating with Recommendation Service`,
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
