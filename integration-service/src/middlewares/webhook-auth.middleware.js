import { Integration } from "../models/index.js";
import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";
import {
  decryptSecret,
  verifyHmacSignature,
} from "../services/crypto.service.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const webhookAuth = async (req, res, next) => {
  try {
    const integrationId =
      req.headers["x-habitloop-integration-id"] ||
      req.headers["x-integration-id"];
    const timestampStr =
      req.headers["x-habitloop-timestamp"] || req.headers["x-timestamp"];
    const signature =
      req.headers["x-habitloop-signature"] || req.headers["x-signature"];

    if (!integrationId || !timestampStr || !signature) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message:
          "Webhook authentication failed: missing required headers (x-habitloop-integration-id, x-habitloop-timestamp, x-habitloop-signature)",
      });
      return res.status(401).json({
        success: false,
        message: "Missing required webhook authentication headers",
        errorCode: "MISSING_WEBHOOK_HEADERS",
      });
    }

    if (!UUID_REGEX.test(integrationId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid integration ID header format",
        errorCode: "INVALID_INTEGRATION_ID",
      });
    }

    // Verify timestamp within replay tolerance
    const timestamp = Number(timestampStr);
    if (isNaN(timestamp) || timestamp <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook timestamp header",
        errorCode: "INVALID_TIMESTAMP",
      });
    }

    // Handle timestamps in seconds vs milliseconds
    const nowSec = Math.floor(Date.now() / 1000);
    const tsSec = timestamp > 1e11 ? Math.floor(timestamp / 1000) : timestamp;
    const tolerance = config.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS || 300;

    if (tsSec < nowSec - tolerance || tsSec > nowSec + 60) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `Webhook timestamp rejected (replay protection): ${tsSec} vs now ${nowSec} (tolerance ${tolerance}s)`,
      });
      return res.status(401).json({
        success: false,
        message: "Webhook timestamp expired or out of allowed tolerance window",
        errorCode: "TIMESTAMP_OUT_OF_BOUNDS",
      });
    }

    // Find integration
    const integration = await Integration.findByPk(integrationId);
    if (!integration) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `Webhook received for non-existent integration ID: ${integrationId}`,
      });
      return res.status(401).json({
        success: false,
        message: "Integration not found",
        errorCode: "INTEGRATION_NOT_FOUND",
      });
    }

    if (integration.status !== "active") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `Webhook rejected for inactive/revoked integration ${integrationId} (status: ${integration.status})`,
      });
      return res.status(401).json({
        success: false,
        message: "Integration is not active",
        errorCode: "INTEGRATION_INACTIVE",
      });
    }

    // Decrypt stored secret
    let secret;
    try {
      secret = decryptSecret(integration.webhookSecretEncrypted);
    } catch (decryptErr) {
      logger.error({
        ...buildLogMeta(req),
        statusCode: 500,
        message: `Failed to decrypt secret for integration ${integrationId}: ${decryptErr.message}`,
      });
      return res.status(500).json({
        success: false,
        message: "Failed to verify webhook signature due to server error",
        errorCode: "DECRYPTION_ERROR",
      });
    }

    // Verify HMAC signature against raw body
    const rawBody = req.rawBody || Buffer.from("");
    const isValid = verifyHmacSignature(secret, timestampStr, rawBody, signature);

    if (!isValid) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `Webhook signature verification failed for integration ${integrationId}`,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature",
        errorCode: "INVALID_SIGNATURE",
      });
    }

    req.integration = integration;
    next();
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: 500,
      message: `Webhook authentication error: ${error.message}`,
    });
    return res.status(500).json({
      success: false,
      message: "Internal webhook authentication error",
      errorCode: "INTERNAL_AUTH_ERROR",
    });
  }
};
