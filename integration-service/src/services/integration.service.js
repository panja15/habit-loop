import { Integration, IntegrationLink, ReceivedEvent } from "../models/index.js";
import AppError from "../utils/appError.js";
import {
  generateWebhookSecret,
  encryptSecret,
} from "./crypto.service.js";
import { verifyActivity } from "../clients/activity.client.js";

export class IntegrationService {
  /**
   * Register a new integration and generate its initial webhook secret.
   * Secret is returned once in plaintext and stored encrypted.
   */
  async createIntegration({ tenantId, userId, provider, name, metadata = {} }) {
    const plaintextSecret = generateWebhookSecret();
    const encryptedSecret = encryptSecret(plaintextSecret);

    const integration = await Integration.create({
      tenantId,
      userId,
      provider,
      name,
      status: "active",
      webhookSecretEncrypted: encryptedSecret,
      metadata,
    });

    const result = integration.toJSON();
    delete result.webhookSecretEncrypted;
    result.webhookSecret = plaintextSecret;

    return result;
  }

  /**
   * List integrations for the current tenant and user.
   */
  async getIntegrations({ tenantId, userId, status }) {
    const where = { tenantId, userId };
    if (status) {
      where.status = status;
    }

    const integrations = await Integration.findAll({
      where,
      attributes: { exclude: ["webhookSecretEncrypted"] },
      include: [
        {
          model: IntegrationLink,
          as: "links",
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return integrations;
  }

  /**
   * Get single integration detail with links.
   */
  async getIntegrationById({ tenantId, userId, id }) {
    const integration = await Integration.findOne({
      where: { id, tenantId, userId },
      attributes: { exclude: ["webhookSecretEncrypted"] },
      include: [
        {
          model: IntegrationLink,
          as: "links",
        },
      ],
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    return integration;
  }

  /**
   * Update integration status, name, or metadata.
   */
  async updateIntegration({ tenantId, userId, id, status, name, metadata }) {
    const integration = await Integration.findOne({
      where: { id, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    if (status) integration.status = status;
    if (name) integration.name = name;
    if (metadata !== undefined) {
      integration.metadata = {
        ...(integration.metadata || {}),
        ...metadata,
      };
    }

    await integration.save();

    const result = integration.toJSON();
    delete result.webhookSecretEncrypted;
    return result;
  }

  /**
   * Revoke integration.
   */
  async deleteIntegration({ tenantId, userId, id }) {
    const integration = await Integration.findOne({
      where: { id, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    integration.status = "revoked";
    await integration.save();

    return { message: "Integration revoked successfully" };
  }

  /**
   * Rotate webhook secret. Returns new plaintext secret once.
   */
  async rotateSecret({ tenantId, userId, id }) {
    const integration = await Integration.findOne({
      where: { id, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    const newPlaintextSecret = generateWebhookSecret();
    integration.webhookSecretEncrypted = encryptSecret(newPlaintextSecret);
    integration.secretLastRotatedAt = new Date();
    await integration.save();

    return { webhookSecret: newPlaintextSecret };
  }

  /**
   * Create an integration link to an Activity Service activity.
   */
  async createLink({
    tenantId,
    userId,
    integrationId,
    activityId,
    externalAccountId,
    eventType,
    authToken,
  }) {
    const integration = await Integration.findOne({
      where: { id: integrationId, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    if (integration.status !== "active") {
      throw new AppError(
        "Cannot add links to an inactive or revoked integration",
        400,
        "INVALID_INTEGRATION_STATUS",
      );
    }

    // Verify activity exists and belongs to this tenant in Activity Service
    await verifyActivity({ activityId, tenantId, authToken });

    // Check duplicate link
    const existingLink = await IntegrationLink.findOne({
      where: {
        integrationId,
        externalAccountId,
        eventType,
      },
    });

    if (existingLink) {
      throw new AppError(
        "Link already exists for this external account and event type",
        409,
        "DUPLICATE_LINK",
      );
    }

    const link = await IntegrationLink.create({
      tenantId,
      userId,
      integrationId,
      activityId,
      externalAccountId,
      eventType,
      status: "active",
    });

    return link;
  }

  /**
   * List links for an integration.
   */
  async getLinks({ tenantId, userId, integrationId }) {
    const integration = await Integration.findOne({
      where: { id: integrationId, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    const links = await IntegrationLink.findAll({
      where: { integrationId, tenantId },
      order: [["createdAt", "ASC"]],
    });

    return links;
  }

  /**
   * Delete an integration link.
   */
  async deleteLink({ tenantId, userId, integrationId, linkId }) {
    const integration = await Integration.findOne({
      where: { id: integrationId, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    const link = await IntegrationLink.findOne({
      where: { id: linkId, integrationId, tenantId },
    });

    if (!link) {
      throw new AppError("Link not found", 404, "LINK_NOT_FOUND");
    }

    await link.destroy();

    return { message: "Link removed successfully" };
  }

  /**
   * Get paginated received events for an integration (excluding rawPayload).
   */
  async getEvents({ tenantId, userId, integrationId, page = 1, limit = 20 }) {
    const integration = await Integration.findOne({
      where: { id: integrationId, tenantId, userId },
    });

    if (!integration) {
      throw new AppError("Integration not found", 404, "INTEGRATION_NOT_FOUND");
    }

    const offset = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
    const pageLimit = Math.min(100, Math.max(1, limit));

    const { count, rows } = await ReceivedEvent.findAndCountAll({
      where: { integrationId, tenantId },
      attributes: { exclude: ["rawPayload"] },
      order: [
        ["receivedAt", "DESC"],
        ["id", "DESC"],
      ],
      offset,
      limit: pageLimit,
    });

    return {
      total: count,
      page: Number(page),
      limit: pageLimit,
      events: rows,
    };
  }
}

export const integrationService = new IntegrationService();
