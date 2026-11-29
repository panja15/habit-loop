import {
  register,
  login,
  selectTenant,
  refreshSession,
  logout as logoutUser,
} from "../services/auth.service.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const registerController = async (req, res, next) => {
  try {
    const { tenantName, inviteToken, email, password } = req.body;
    const correlationId = req.correlationId;

    logger.info({
      ...buildLogMeta(req),
      message: inviteToken
        ? `Initiating invite registration for email: "${email}"`
        : `Initiating registration request for tenant: "${tenantName}", email: "${email}"`,
    });

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const hasTenantName = typeof tenantName === "string" && tenantName.trim().length > 0;
    const hasInviteToken = typeof inviteToken === "string" && inviteToken.trim().length > 0;

    if (
      (!hasTenantName && !hasInviteToken) ||
      typeof email !== "string" ||
      !email.trim() ||
      !emailRegex.test(email.trim()) ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: "Registration rejected: Invalid or missing fields",
      });
      return res.status(400).json({
        message:
          "Tenant name (or invite token), valid email and password (minimum 8 characters) are required",
      });
    }

    const result = await register(
      {
        tenantName: hasTenantName ? tenantName.trim() : undefined,
        inviteToken: hasInviteToken ? inviteToken.trim() : undefined,
        email: email.trim(),
        password,
      },
      correlationId,
    );

    logger.info({
      ...buildLogMeta(req),
      statusCode: 201,
      userId: result.user.id,
      message: `Registration completed successfully for user ${result.user.id} in tenant ${result.tenant.id}`,
    });

    res.status(201).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Controller error in registerController: ${error.message}`,
    });
    next(error);
  }
};

export const loginController = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const correlationId = req.correlationId;

    logger.info({
      ...buildLogMeta(req),
      message: `Initiating login for email: "${email}"`,
    });

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: "Login rejected: Email and password are required",
      });
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const result = await login({ email, password }, correlationId);

    logger.info({
      ...buildLogMeta(req),
      statusCode: 200,
      userId: result.user.id,
      message: `User ${result.user.id} authenticated successfully with ${result.tenants.length} available tenant(s)`,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Controller error in loginController: ${error.message}`,
    });
    next(error);
  }
};

export const selectTenantController = async (req, res, next) => {
  try {
    const { tenantId } = req.body;
    const correlationId = req.correlationId;

    logger.info({
      ...buildLogMeta(req),
      userId: req.user?.sub,
      message: `User ${req.user?.sub} selecting tenant "${tenantId}"`,
    });

    if (typeof tenantId !== "string" || !tenantId.trim()) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: "Tenant selection rejected: Tenant ID is required",
      });
      return res.status(400).json({
        message: "Tenant ID is required",
      });
    }

    const result = await selectTenant(
      {
        userId: req.user.sub,
        tenantId: tenantId.trim(),
      },
      correlationId,
    );

    logger.info({
      ...buildLogMeta(req),
      statusCode: 200,
      userId: req.user?.sub,
      message: `User ${req.user?.sub} selected tenant ${result.tenant.id} (${result.tenant.name}) successfully with role ${result.tenant.role}`,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      userId: req.user?.sub,
      statusCode: error.statusCode || 500,
      message: `Controller error in selectTenantController: ${error.message}`,
    });
    next(error);
  }
};


export const refreshTokenController = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const correlationId = req.correlationId;

    logger.info({
      ...buildLogMeta(req),
      message: "Initiating refresh token rotation",
    });

    if (!refreshToken || typeof refreshToken !== "string") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: "Refresh token rotation rejected: Missing refreshToken in body",
      });
      return res.status(400).json({
        message: "Refresh token is required",
      });
    }

    const result = await refreshSession(refreshToken, correlationId);

    logger.info({
      ...buildLogMeta(req),
      statusCode: 200,
      message: "Refresh token rotated and new session tokens issued successfully",
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: error.statusCode || 500,
      message: `Controller error in refreshTokenController: ${error.message}`,
    });
    next(error);
  }
};

export const logoutController = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const correlationId = req.correlationId;

    logger.info({
      ...buildLogMeta(req),
      userId: req.user?.sub,
      message: `Initiating logout for user ${req.user?.sub}`,
    });

    if (!refreshToken || typeof refreshToken !== "string") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: "Logout rejected: Missing refreshToken in body",
      });
      return res.status(400).json({
        message: "Refresh token is required",
      });
    }

    const result = await logoutUser(refreshToken, req.user.sub, correlationId);

    logger.info({
      ...buildLogMeta(req),
      statusCode: 200,
      userId: req.user?.sub,
      message: `User ${req.user?.sub} logged out successfully`,
    });

    res.status(200).json(result);
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      userId: req.user?.sub,
      statusCode: error.statusCode || 500,
      message: `Controller error in logoutController: ${error.message}`,
    });
    next(error);
  }
};
