class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly success: false;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, errorCode = "APP_ERROR") {
    super(message);

    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.success = false;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
