import {
  acceptInvite,
  createInvite,
  createTenant,
  listMembers,
  listPendingInvites,
  listUserTenants,
  removeMember,
  revokeInvite,
  updateMemberRole,
} from "../services/tenant.service.js";
import AppError from "../utils/appError.js";

function assertTenantMatch(req) {
  if (!req.user?.tenantId || req.user.tenantId !== req.params.id) {
    throw new AppError(
      "Active workspace token does not match requested workspace",
      403,
      "TENANT_MISMATCH",
    );
  }
}

export const createTenantController = async (req, res, next) => {
  try {
    const result = await createTenant(
      { userId: req.user.sub, name: req.body.name },
      req.correlationId,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const listTenantsController = async (req, res, next) => {
  try {
    const tenants = await listUserTenants(req.user.sub);
    res.status(200).json({ tenants });
  } catch (err) {
    next(err);
  }
};

export const createInviteController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const result = await createInvite({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
      email: req.body.email,
      role: req.body.role,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const listInvitesController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const invites = await listPendingInvites({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
    });
    res.status(200).json({ invites });
  } catch (err) {
    next(err);
  }
};

export const revokeInviteController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const result = await revokeInvite({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
      inviteId: req.params.inviteId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const acceptInviteController = async (req, res, next) => {
  try {
    const result = await acceptInvite(
      { userId: req.user.sub, token: req.body.token },
      req.correlationId,
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const listMembersController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const members = await listMembers({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
    });
    res.status(200).json({ members });
  } catch (err) {
    next(err);
  }
};

export const updateMemberRoleController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const member = await updateMemberRole({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
      targetUserId: req.params.userId,
      role: req.body.role,
    });
    res.status(200).json({ member });
  } catch (err) {
    next(err);
  }
};

export const removeMemberController = async (req, res, next) => {
  try {
    assertTenantMatch(req);
    const result = await removeMember({
      tenantId: req.user.tenantId,
      actorUserId: req.user.sub,
      targetUserId: req.params.userId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};
