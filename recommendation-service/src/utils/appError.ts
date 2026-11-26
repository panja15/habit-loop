export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly success: false;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode = 500,
    errorCode = "APP_ERROR",
    details?: unknown,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.success = false;
    this.isOperational = true;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, errorCode = "VALIDATION_ERROR", details?: unknown): AppError {
    return new AppError(message, 400, errorCode, details);
  }

  static unauthorized(message = "Authentication required", errorCode = "UNAUTHORIZED"): AppError {
    return new AppError(message, 401, errorCode);
  }

  static forbidden(message = "Access forbidden", errorCode = "FORBIDDEN"): AppError {
    return new AppError(message, 403, errorCode);
  }

  static notFound(message = "Resource not found", errorCode = "NOT_FOUND"): AppError {
    return new AppError(message, 404, errorCode);
  }

  static conflict(message: string, errorCode = "CONFLICT", details?: unknown): AppError {
    return new AppError(message, 409, errorCode, details);
  }

  static unprocessable(
    message: string,
    errorCode = "UNPROCESSABLE_ENTITY",
    details?: unknown,
  ): AppError {
    return new AppError(message, 422, errorCode, details);
  }

  static serviceUnavailable(
    message = "Upstream service unavailable",
    errorCode = "SERVICE_UNAVAILABLE",
  ): AppError {
    return new AppError(message, 503, errorCode);
  }
}

export default AppError;
