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

    // 422 if rejected (no link), 200 if duplicate, 202 if accepted
    let statusCode = 202;
    if (result.rejected) {
      statusCode = 422;
    } else if (result.deduplicated) {
      statusCode = 200;
    }

    res.status(statusCode).json({
      success: !result.rejected,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};
