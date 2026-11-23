import express from "express";
import { webhookAuth } from "../middlewares/webhook-auth.middleware.js";
import { handleWebhookController } from "../controllers/webhook.controller.js";

const router = express.Router();

/**
 * Webhook ingestion endpoint.
 * Protected by HMAC signature authentication and timestamp replay protection.
 * POST /api/v1/integrations/webhooks/:provider
 */
router.post("/:provider", webhookAuth, handleWebhookController);

export default router;
