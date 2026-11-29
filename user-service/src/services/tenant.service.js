import crypto from "node:crypto";
import { Op } from "sequelize";

import {
  sequelize,
  User,
  Tenant,
  Membership,
  RefreshToken,
  TenantInvite,
} from "../models/index.js";
import { generateAccessToken, hashToken } from "../utils/token.js";
import { createRefreshSession } from "./auth.service.js";
import AppError from "../utils/appError.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const createTenant = async ({ userId, name }, correlationId = null) => {
  const user = await User.findByPk(userId);
  if (!user || user.status !== "active") {
    throw new AppError("User account is not active", 403, "USER_INACTIVE");
  }

  return await sequelize.transaction(async (transaction) => {
    const tenant = await Tenant.create({ name: name.trim() }, { transaction });
    const membership = await Membership.create(
      {
        userId,
        tenantId: tenant.id,
        role: "admin",
        status: "active",
      },
      { transaction },
    );

    const refreshToken = await createRefreshSession(
      userId,
      tenant.id,
      transaction,
      correlationId,
    );
    const accessToken = await generateAccessToken(
      user,
      tenant.id,
      membership.role,
      correlationId,
    );

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        role: membership.role,
        status: membership.status,
      },
      accessToken,
      refreshToken,
    };
  });
};

export const listUserTenants = async (userId) => {
  const memberships = await Membership.findAll({
    where: { userId, status: "active" },
    include: [
      {
        model: Tenant,
        as: "tenant",
        where: { status: "active" },
        attributes: ["id", "name", "status"],
      },
    ],
    order: [["createdAt", "ASC"]],
  });

  return memberships.map((m) => ({
    id: m.tenant.id,
    name: m.tenant.name,
    role: m.role,
    status: m.status,
  }));
};

async function requireTenantAdmin(tenantId, actorUserId, transaction) {
  const membership = await Membership.findOne({
    where: {
      tenantId,
      userId: actorUserId,
      status: "active",
    },
    transaction,
  });

  if (!membership || membership.role !== "admin") {
    throw new AppError(
      "Admin privileges in this workspace are required",
      403,
      "FORBIDDEN",
    );
  }
  return membership;
}

export const createInvite = async ({
  tenantId,
  actorUserId,
  email,
  role = "member",
}) => {
  await requireTenantAdmin(tenantId, actorUserId);

  const normalizedEmail = email.trim().toLowerCase();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const invite = await TenantInvite.create({
    tenantId,
    email: normalizedEmail,
    role,
    tokenHash: hashToken(rawToken),
    invitedBy: actorUserId,
    expiresAt,
  });

  return {
    invite: {
      id: invite.id,
      tenantId: invite.tenantId,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    },
    token: rawToken,
  };
};

export const listPendingInvites = async ({ tenantId, actorUserId }) => {
  await requireTenantAdmin(tenantId, actorUserId);

  const invites = await TenantInvite.findAll({
    where: {
      tenantId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { [Op.gt]: new Date() },
    },
    attributes: ["id", "tenantId", "email", "role", "expiresAt", "createdAt"],
    order: [["createdAt", "DESC"]],
  });

  return invites;
};

export const revokeInvite = async ({ tenantId, actorUserId, inviteId }) => {
  await requireTenantAdmin(tenantId, actorUserId);

  const invite = await TenantInvite.findOne({
    where: {
      id: inviteId,
      tenantId,
      acceptedAt: null,
      revokedAt: null,
    },
  });

  if (!invite) {
    throw new AppError("Invite not found", 404, "INVITE_NOT_FOUND");
  }

  invite.revokedAt = new Date();
  await invite.save();
  return { message: "Invite revoked" };
};

export const acceptInvite = async ({ userId, token }, correlationId = null) => {
  const user = await User.findByPk(userId);
  if (!user || user.status !== "active") {
    throw new AppError("User account is not active", 403, "USER_INACTIVE");
  }

  const callerEmail = user.email.trim().toLowerCase();

  return await sequelize.transaction(async (transaction) => {
    const invite = await TenantInvite.findOne({
      where: {
        tokenHash: hashToken(token.trim()),
        acceptedAt: null,
        revokedAt: null,
      },
      include: [
        {
          model: Tenant,
          as: "tenant",
          where: { status: "active" },
        },
      ],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !invite ||
      invite.expiresAt <= new Date() ||
      invite.email !== callerEmail
    ) {
      throw new AppError("Invite not found or no longer valid", 404, "INVITE_NOT_FOUND");
    }

    const existingMembership = await Membership.findOne({
      where: {
        userId,
        tenantId: invite.tenantId,
      },
      transaction,
    });

    let membership;
    if (existingMembership && existingMembership.status === "active") {
      throw new AppError(
        "You are already a member of this workspace",
        409,
        "ALREADY_MEMBER",
      );
    } else if (existingMembership) {
      existingMembership.role = invite.role;
      existingMembership.status = "active";
      await existingMembership.save({ transaction });
      membership = existingMembership;
    } else {
      membership = await Membership.create(
        {
          userId,
          tenantId: invite.tenantId,
          role: invite.role,
          status: "active",
        },
        { transaction },
      );
    }

    invite.acceptedAt = new Date();
    await invite.save({ transaction });

    const refreshToken = await createRefreshSession(
      userId,
      invite.tenantId,
      transaction,
      correlationId,
    );
    const accessToken = await generateAccessToken(
      user,
      invite.tenantId,
      membership.role,
      correlationId,
    );

    return {
      tenant: {
        id: invite.tenant.id,
        name: invite.tenant.name,
        role: membership.role,
        status: membership.status,
      },
      accessToken,
      refreshToken,
    };
  });
};

export const listMembers = async ({ tenantId, actorUserId }) => {
  await requireTenantAdmin(tenantId, actorUserId);

  const members = await Membership.findAll({
    where: { tenantId, status: "active" },
    include: [
      {
        model: User,
        as: "user",
        attributes: ["id", "email", "status"],
      },
    ],
    order: [["createdAt", "ASC"]],
  });

  return members.map((m) => ({
    userId: m.userId,
    email: m.user.email,
    role: m.role,
    status: m.status,
    joinedAt: m.createdAt,
  }));
};

export const updateMemberRole = async ({
  tenantId,
  actorUserId,
  targetUserId,
  role,
}) => {
  return await sequelize.transaction(async (transaction) => {
    await requireTenantAdmin(tenantId, actorUserId, transaction);

    const target = await Membership.findOne({
      where: { tenantId, userId: targetUserId, status: "active" },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!target) {
      throw new AppError("Member not found", 404, "MEMBER_NOT_FOUND");
    }

    const user = await User.findByPk(targetUserId, {
      attributes: ["id", "email"],
      transaction,
    });

    if (target.role === "admin" && role !== "admin") {
      const adminCount = await Membership.count({
        where: { tenantId, role: "admin", status: "active" },
        transaction,
      });
      if (adminCount <= 1) {
        throw new AppError(
          "Cannot demote the last admin of the workspace",
          409,
          "LAST_ADMIN_GUARD",
        );
      }
    }

    target.role = role;
    await target.save({ transaction });

    // Revoke refresh tokens so next refresh picks up the new role
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { userId: targetUserId, tenantId, revokedAt: null }, transaction },
    );

    return {
      userId: target.userId,
      email: user?.email ?? "",
      role: target.role,
      status: target.status,
    };
  });
};

export const removeMember = async ({
  tenantId,
  actorUserId,
  targetUserId,
}) => {
  return await sequelize.transaction(async (transaction) => {
    if (actorUserId !== targetUserId) {
      await requireTenantAdmin(tenantId, actorUserId, transaction);
    }

    const target = await Membership.findOne({
      where: { tenantId, userId: targetUserId, status: "active" },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!target) {
      throw new AppError("Member not found", 404, "MEMBER_NOT_FOUND");
    }

    if (target.role === "admin") {
      const adminCount = await Membership.count({
        where: { tenantId, role: "admin", status: "active" },
        transaction,
      });
      if (adminCount <= 1) {
        throw new AppError(
          "Cannot remove the last admin of the workspace",
          409,
          "LAST_ADMIN_GUARD",
        );
      }
    }

    await target.destroy({ transaction });

    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { userId: targetUserId, tenantId, revokedAt: null }, transaction },
    );

    return { message: "Member removed from workspace" };
  });
};
