import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createIntegrationSchema,
  updateIntegrationSchema,
  integrationIdParamSchema,
  createLinkSchema,
  linkParamsSchema,
  listIntegrationsQuerySchema,
} from "../schema/integration.schema.js";
import {
  createIntegrationController,
  listIntegrationsController,
  getIntegrationByIdController,
  updateIntegrationController,
  deleteIntegrationController,
  rotateSecretController,
  createLinkController,
  listLinksController,
  deleteLinkController,
  getEventsController,
} from "../controllers/integration.controller.js";

const router = express.Router();

router.use(authenticate);

// Integration CRUD
router.post(
  "/",
  validate(createIntegrationSchema, "body"),
  createIntegrationController,
);

router.get(
  "/",
  validate(listIntegrationsQuerySchema, "query"),
  listIntegrationsController,
);

router.get(
  "/:id",
  validate(integrationIdParamSchema, "params"),
  getIntegrationByIdController,
);

router.patch(
  "/:id",
  validate(integrationIdParamSchema, "params"),
  validate(updateIntegrationSchema, "body"),
  updateIntegrationController,
);

router.delete(
  "/:id",
  validate(integrationIdParamSchema, "params"),
  deleteIntegrationController,
);

// Secret rotation
router.post(
  "/:id/rotate-secret",
  validate(integrationIdParamSchema, "params"),
  rotateSecretController,
);

// Integration Links
router.post(
  "/:id/links",
  validate(integrationIdParamSchema, "params"),
  validate(createLinkSchema, "body"),
  createLinkController,
);

router.get(
  "/:id/links",
  validate(integrationIdParamSchema, "params"),
  listLinksController,
);

router.delete(
  "/:id/links/:linkId",
  validate(linkParamsSchema, "params"),
  deleteLinkController,
);

// Paginated received events
router.get(
  "/:id/events",
  validate(integrationIdParamSchema, "params"),
  getEventsController,
);

export default router;
