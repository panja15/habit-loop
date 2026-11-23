import { webhookService } from "../services/webhook.service.js";

export const handleWebhookController = async (req, res, next) => {
  try {
    const { provider } = req.params;
    const integration = req.integration;
    const rawPayload = req.body;

    const result = await webhookService.ingestWebhook({
      provider,
      integration,
      rawPayload,
    });

    // If deduplicated or ignored, return 200; if newly accepted, return 202
    const statusCode = result.deduplicated || result.ignored ? 200 : 202;

    res.status(statusCode).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};
