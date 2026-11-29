import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";
import {
  sequelize,
  User,
  Tenant,
  Membership,
  RefreshToken,
  TenantInvite,
} from "../models/index.js";
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  verifyToken,
} from "../utils/token.js";

export const createRefreshSession = async (
  userId,
  tenantId,
  transaction,
  correlationId = null,
) => {
  try {
    logger.info({
      correlationId,
      userId,
      message: `Creating refresh token session for user ${userId} in tenant ${tenantId}`,
    });

    const refreshToken = await generateRefreshToken(
      userId,
      tenantId,
      correlationId,
    );
    const decoded = jwt.decode(refreshToken);

    await RefreshToken.create(
      {
        userId,
        tenantId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(decoded.exp * 1000),
      },
      { transaction },
    );

    logger.info({
      correlationId,
      userId,
      message: `Refresh token session created successfully for user ${userId}`,
    });

    return refreshToken;
  } catch (error) {
    logger.error({
      correlationId,
      userId,
      statusCode: 500,
      message: `Error creating refresh session for user ${userId}: ${error.message}`,
    });
    throw error;
  }
};

export const refreshSession = async (token, correlationId = null) => {
  try {
    logger.info({
      correlationId,
      message: "Verifying refresh token for session rotation",
    });

    let payload;

    try {
      payload = await verifyToken(token, config.JWT_REFRESH_SECRET, correlationId);
    } catch {
      const error = new Error("Invalid or expired refresh token");
      error.statusCode = 401;
      throw error;
    }

    if (payload.tokenType !== "refresh") {
      logger.warn({
        correlationId,
        statusCode: 401,
        message: "Refresh token rejected: Token type is not 'refresh'",
      });
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    return await sequelize.transaction(async (transaction) => {
      logger.info({
        correlationId,
        userId: payload.sub,
        message: `Looking up active stored refresh token for user ${payload.sub} in tenant ${payload.tenantId}`,
      });

      const storedToken = await RefreshToken.findOne({
        where: {
          userId: payload.sub,
          tenantId: payload.tenantId,
          tokenHash: hashToken(token),
          revokedAt: null,
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!storedToken || storedToken.expiresAt <= new Date()) {
        logger.warn({
          correlationId,
          userId: payload.sub,
          statusCode: 401,
          message: "Refresh token rejected: Token already revoked or expired",
        });
        const error = new Error("Refresh token revoked or expired");
        error.statusCode = 401;
        throw error;
      }

      const membership = await Membership.findOne({
        where: {
          userId: payload.sub,
          tenantId: payload.tenantId,
          status: "active",
        },
        include: [
          {
            model: User,
            as: "user",
            where: { status: "active" },
          },
          {
            model: Tenant,
            as: "tenant",
            where: { status: "active" },
          },
        ],
        transaction,
      });

      if (!membership) {
        logger.warn({
          correlationId,
          userId: payload.sub,
          statusCode: 403,
          message: `Tenant membership or tenant is no longer active for user ${payload.sub} in tenant ${payload.tenantId}`,
        });
        const error = new Error("Tenant membership is no longer active");
        error.statusCode = 403;
        throw error;
      }

      storedToken.revokedAt = new Date();
      await storedToken.save({ transaction });

      logger.info({
        correlationId,
        userId: payload.sub,
        message: `Previous refresh token revoked for user ${payload.sub}`,
      });

      const user = membership.user;

      const newRefreshToken = await createRefreshSession(
        user.id,
        payload.tenantId,
        transaction,
        correlationId,
      );

      const accessToken = await generateAccessToken(
        user,
        payload.tenantId,
        membership.role,
        correlationId,
      );

      logger.info({
        correlationId,
        userId: user.id,
        message: `New access and refresh tokens generated successfully for user ${user.id} in tenant ${payload.tenantId}`,
      });

      return { accessToken, refreshToken: newRefreshToken };
    });
  } catch (error) {
    logger.error({
      correlationId,
      statusCode: error.statusCode || 500,
      message: `Error in refreshSession service: ${error.message}`,
    });
    throw error;
  }
};

export const logout = async (token, userId, correlationId = null) => {
  try {
    logger.info({
      correlationId,
      userId,
      message: `Processing logout and revocation for user ${userId}`,
    });

    let payload;

    try {
      payload = await verifyToken(token, config.JWT_REFRESH_SECRET, correlationId);
    } catch {
      const error = new Error("Invalid or expired refresh token");
      error.statusCode = 401;
      throw error;
    }

    if (payload.sub !== userId || payload.tokenType !== "refresh") {
      logger.warn({
        correlationId,
        userId,
        statusCode: 401,
        message: `Logout rejected: Token sub (${payload.sub}) does not match authenticated user (${userId})`,
      });
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    const storedToken = await RefreshToken.findOne({
      where: {
        userId,
        tenantId: payload.tenantId,
        tokenHash: hashToken(token),
      },
    });

    if (!storedToken || storedToken.revokedAt) {
      logger.warn({
        correlationId,
        userId,
        statusCode: 401,
        message: `Logout rejected: Token already revoked or non-existent for user ${userId}`,
      });
      const error = new Error("Invalid or revoked refresh token");
      error.statusCode = 401;
      throw error;
    }

    storedToken.revokedAt = new Date();
    await storedToken.save();

    logger.info({
      correlationId,
      userId,
      message: `Refresh token revoked successfully for user ${userId}`,
    });

    return { message: "Logged out successfully" };
  } catch (error) {
    logger.error({
      correlationId,
      userId,
      statusCode: error.statusCode || 500,
      message: `Error in logout service: ${error.message}`,
    });
    throw error;
  }
};

// Register a new user (creates a personal workspace unless inviteToken is provided)
export const register = async (
  { tenantName, inviteToken, email, password },
  correlationId = null,
) => {
  try {
    const normalizedEmail = email.trim().toLowerCase();

    logger.info({
      correlationId,
      message: inviteToken
        ? `Starting invite-based registration for email "${normalizedEmail}"`
        : `Starting registration transaction for tenant "${tenantName}" and email "${normalizedEmail}"`,
    });

    return await sequelize.transaction(async (transaction) => {
      const existingUser = await User.findOne({
        where: { email: normalizedEmail },
        transaction,
      });

      if (existingUser) {
        logger.warn({
          correlationId,
          statusCode: 409,
          message: `Registration conflict: Email ${normalizedEmail} is already registered`,
        });
        const error = new Error("Email is already registered");
        error.statusCode = 409;
        throw error;
      }

      const passwordHash = await bcrypt.hash(password, 12);

      let tenant;
      let role = "admin";

      if (inviteToken) {
        const invite = await TenantInvite.findOne({
          where: {
            tokenHash: hashToken(inviteToken.trim()),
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
          invite.email !== normalizedEmail
        ) {
          const error = new Error("Invite not found, expired, or email mismatch");
          error.statusCode = 404;
          throw error;
        }

        tenant = invite.tenant;
        role = invite.role;
        invite.acceptedAt = new Date();
        await invite.save({ transaction });
      } else {
        tenant = await Tenant.create({ name: tenantName }, { transaction });
        logger.info({
          correlationId,
          message: `Tenant created: "${tenant.name}" (${tenant.id})`,
        });
      }

      const user = await User.create(
        {
          email: normalizedEmail,
          passwordHash,
        },
        { transaction },
      );

      const membership = await Membership.create(
        {
          userId: user.id,
          tenantId: tenant.id,
          role,
          status: "active",
        },
        { transaction },
      );

      const refreshToken = await createRefreshSession(
        user.id,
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
        user: {
          id: user.id,
          email: user.email,
        },
        tenant: {
          id: tenant.id,
          name: tenant.name,
          role: membership.role,
        },
        accessToken,
        refreshToken,
      };
    });
  } catch (error) {
    logger.error({
      correlationId,
      statusCode: error.statusCode || 500,
      message: `Error in register service: ${error.message}`,
    });
    throw error;
  }
};

// Authenticate user and return their available tenants
export const login = async ({ email, password }, correlationId = null) => {
  try {
    const normalizedEmail = email.trim().toLowerCase();

    logger.info({
      correlationId,
      message: `Authenticating user credentials for email: ${normalizedEmail}`,
    });

    const user = await User.findOne({
      where: { email: normalizedEmail },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      logger.warn({
        correlationId,
        statusCode: 401,
        message: `Authentication failed: Invalid email or password for ${normalizedEmail}`,
      });
      const error = new Error("Invalid email or password");
      error.statusCode = 401;
      throw error;
    }

    if (user.status !== "active") {
      logger.warn({
        correlationId,
        userId: user.id,
        statusCode: 403,
        message: `Authentication rejected: User ${user.id} account status is '${user.status}'`,
      });
      const error = new Error("User account is not active");
      error.statusCode = 403;
      throw error;
    }

    const memberships = await Membership.findAll({
      where: {
        userId: user.id,
        status: "active",
      },
      include: [
        {
          model: Tenant,
          as: "tenant",
          where: { status: "active" },
          attributes: ["id", "name"],
        },
      ],
    });

    logger.info({
      correlationId,
      userId: user.id,
      message: `User ${user.id} authenticated successfully. Retrieved ${memberships.length} active tenant memberships`,
    });

    const sessionToken = jwt.sign(
      { sub: user.id },
      config.JWT_ACCESS_SECRET,
      { expiresIn: config.JWT_ACCESS_EXPIRES_IN || "15m" },
    );

    return {
      user: {
        id: user.id,
        email: user.email,
      },
      tenants: memberships.map((membership) => ({
        id: membership.tenant.id,
        name: membership.tenant.name,
        role: membership.role,
      })),
      accessToken: sessionToken,
      token: sessionToken,
    };
  } catch (error) {
    logger.error({
      correlationId,
      statusCode: error.statusCode || 500,
      message: `Error in login service: ${error.message}`,
    });
    throw error;
  }
};

// Select an active tenant and issue tenant-scoped tokens
export const selectTenant = async (
  { userId, tenantId },
  correlationId = null,
) => {
  try {
    logger.info({
      correlationId,
      userId,
      message: `User ${userId} selecting tenant ${tenantId}`,
    });

    const user = await User.findByPk(userId);
    if (!user || user.status !== "active") {
      logger.warn({
        correlationId,
        userId,
        statusCode: 403,
        message: `Tenant selection rejected: User ${userId} account status is not active`,
      });
      const error = new Error("User account is not active");
      error.statusCode = 403;
      throw error;
    }

    const membership = await Membership.findOne({
      where: {
        userId,
        tenantId,
        status: "active",
      },
      include: [
        {
          model: Tenant,
          as: "tenant",
          where: { status: "active" },
        },
      ],
    });

    if (!membership) {
      logger.warn({
        correlationId,
        userId,
        statusCode: 403,
        message: `Tenant selection rejected: User ${userId} does not have an active membership in tenant ${tenantId}`,
      });
      const error = new Error("You do not have access to this tenant");
      error.statusCode = 403;
      throw error;
    }

    return await sequelize.transaction(async (transaction) => {
      const refreshToken = await createRefreshSession(
        userId,
        tenantId,
        transaction,
        correlationId,
      );

      const accessToken = await generateAccessToken(
        user,
        tenantId,
        membership.role,
        correlationId,
      );

      logger.info({
        correlationId,
        userId,
        message: `Tenant-scoped tokens issued successfully for user ${userId} in tenant ${tenantId} with role ${membership.role}`,
      });

      return {
        accessToken,
        refreshToken,
        tenant: {
          id: membership.tenant.id,
          name: membership.tenant.name,
          role: membership.role,
        },
      };
    });
  } catch (error) {
    logger.error({
      correlationId,
      userId,
      statusCode: error.statusCode || 500,
      message: `Error in selectTenant service: ${error.message}`,
    });
    throw error;
  }
};
