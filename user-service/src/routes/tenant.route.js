import { Router } from "express";
import {
  acceptInviteController,
  createInviteController,
  createTenantController,
  listInvitesController,
  listMembersController,
  listTenantsController,
  removeMemberController,
  revokeInviteController,
  updateMemberRoleController,
} from "../controllers/tenant.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  acceptInviteSchema,
  createInviteSchema,
  createTenantSchema,
  updateMemberRoleSchema,
} from "../schema/tenant.schema.js";

const router = Router();

router.post(
  "/tenants",
  authenticate,
  validate(createTenantSchema),
  createTenantController,
);
router.get("/tenants", authenticate, listTenantsController);

router.post(
  "/tenants/:id/invites",
  authenticate,
  validate(createInviteSchema),
  createInviteController,
);
router.get("/tenants/:id/invites", authenticate, listInvitesController);
router.delete(
  "/tenants/:id/invites/:inviteId",
  authenticate,
  revokeInviteController,
);

router.post(
  "/tenant-invites/accept",
  authenticate,
  validate(acceptInviteSchema),
  acceptInviteController,
);

router.get("/tenants/:id/members", authenticate, listMembersController);
router.patch(
  "/tenants/:id/members/:userId",
  authenticate,
  validate(updateMemberRoleSchema),
  updateMemberRoleController,
);
router.delete(
  "/tenants/:id/members/:userId",
  authenticate,
  removeMemberController,
);

export default router;
