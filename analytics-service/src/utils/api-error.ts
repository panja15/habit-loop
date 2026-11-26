export class ApiError extends Error {
  public statusCode: number;
  public details: unknown;

  constructor(message: string, statusCode = 500, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(message: string, details: unknown = null) {
    return new ApiError(message, 400, details);
  }

  static unauthorized(message = "Unauthorized", details: unknown = null) {
    return new ApiError(message, 401, details);
  }

  static forbidden(message = "Forbidden", details: unknown = null) {
    return new ApiError(message, 403, details);
  }

  static notFound(message = "Resource not found", details: unknown = null) {
    return new ApiError(message, 404, details);
  }

  static conflict(message: string, details: unknown = null) {
    return new ApiError(message, 409, details);
  }

  static internal(message = "Internal server error", details: unknown = null) {
    return new ApiError(message, 500, details);
  }
}
