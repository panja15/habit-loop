import { integrationService } from "../services/integration.service.js";

export const createIntegrationController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { provider, name, metadata } = req.body;

    const integration = await integrationService.createIntegration({
      tenantId,
      userId,
      provider,
      name,
      metadata,
    });

    res.status(201).json({
      success: true,
      data: integration,
    });
  } catch (error) {
    next(error);
  }
};

export const listIntegrationsController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { status } = req.query;

    const integrations = await integrationService.getIntegrations({
      tenantId,
      userId,
      status,
    });

    res.status(200).json({
      success: true,
      data: integrations,
    });
  } catch (error) {
    next(error);
  }
};

export const getIntegrationByIdController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id } = req.params;

    const integration = await integrationService.getIntegrationById({
      tenantId,
      userId,
      id,
    });

    res.status(200).json({
      success: true,
      data: integration,
    });
  } catch (error) {
    next(error);
  }
};

export const updateIntegrationController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id } = req.params;
    const { status, name, metadata } = req.body;

    const updated = await integrationService.updateIntegration({
      tenantId,
      userId,
      id,
      status,
      name,
      metadata,
    });

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteIntegrationController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id } = req.params;

    const result = await integrationService.deleteIntegration({
      tenantId,
      userId,
      id,
    });

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const rotateSecretController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id } = req.params;

    const result = await integrationService.rotateSecret({
      tenantId,
      userId,
      id,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const createLinkController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id: integrationId } = req.params;
    const { activityId, externalAccountId, eventType } = req.body;
    const authToken = req.rawToken;

    const link = await integrationService.createLink({
      tenantId,
      userId,
      integrationId,
      activityId,
      externalAccountId,
      eventType,
      authToken,
    });

    res.status(201).json({
      success: true,
      data: link,
    });
  } catch (error) {
    next(error);
  }
};

export const listLinksController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id: integrationId } = req.params;

    const links = await integrationService.getLinks({
      tenantId,
      userId,
      integrationId,
    });

    res.status(200).json({
      success: true,
      data: links,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteLinkController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id: integrationId, linkId } = req.params;

    const result = await integrationService.deleteLink({
      tenantId,
      userId,
      integrationId,
      linkId,
    });

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const getEventsController = async (req, res, next) => {
  try {
    const { tenantId, id: userId } = req.user;
    const { id: integrationId } = req.params;
    const { page, limit } = req.query;

    const result = await integrationService.getEvents({
      tenantId,
      userId,
      integrationId,
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
