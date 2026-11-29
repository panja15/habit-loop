import type { Request, Response } from "express";
import type { ClientRequest } from "node:http";
import type { Socket } from "node:net";
import { createProxyMiddleware } from "http-proxy-middleware";

import { config } from "../config/index.js";
import discovery from "../clients/consul.client.js";
import AppError from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const challengeProxy = createProxyMiddleware<Request, Response>({
  target: config.CHALLENGE_SERVICE_URL,
  router: async (req) => {
    try {
      const instance = await discovery.getNextAvailableInstance(
        config.CHALLENGE_SERVICE_NAME,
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
        message: `Consul service discovery lookup failed for ${config.CHALLENGE_SERVICE_NAME}: ${discoveryError instanceof Error ? discoveryError.message : String(discoveryError)}. Falling back to default URL.`,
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
      "SERVICE_UNAVAILABLE",
    );
  },
  changeOrigin: true,
  pathRewrite: (_path, req) => {
    const orig = req.originalUrl || _path;
    if (orig.startsWith("/api/v1/challenge-invites")) {
      return orig.replace(
        /^\/api\/v1\/challenge-invites/,
        `/api/v1/${config.CHALLENGE_SERVICE_NAME}/challenge-invites`,
      );
    }
    if (orig.startsWith("/api/v1/challenges")) {
      return orig.replace(
        /^\/api\/v1\/challenges/,
        `/api/v1/${config.CHALLENGE_SERVICE_NAME}/challenges`,
      );
    }
    return orig;
  },
  on: {
    proxyReq: (proxyReq: ClientRequest, req: Request) => {
      if (req.correlationId) {
        proxyReq.setHeader("x-correlation-id", req.correlationId);
      }
      if (req.user) {
        proxyReq.setHeader("x-user-id", req.user.id || req.user.sub || "");
        proxyReq.setHeader("x-tenant-id", req.user.tenantId || "");
        proxyReq.setHeader("x-user-role", req.user.role || "");
      }
    },
    error: (err: Error, req: Request, res: Response | Socket) => {
      logger.error({
        correlationId: req.correlationId,
        serviceName: config.CHALLENGE_SERVICE_NAME,
        message: `Proxy Error: ${err.message}`,
      });
      if ("headersSent" in res && !res.headersSent) {
        res.status(503).json({
          status: "error",
          errorCode: "SERVICE_UNAVAILABLE",
          message: `${config.CHALLENGE_SERVICE_NAME} is unavailable`,
        });
      }
    },
  },
});
