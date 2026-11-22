class AppError extends Error {
  constructor(message, statusCode = 500, errorCode = "APP_ERROR") {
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
