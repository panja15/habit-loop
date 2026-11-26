import { Response } from "express";

export class ApiResponse {
  static success(res: Response, data: unknown = null, message = "Success", statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
    });
  }

  static error(res: Response, message = "Internal server error", statusCode = 500, errors: unknown = null) {
    return res.status(statusCode).json({
      success: false,
      message,
      ...(errors ? { errors } : {}),
    });
  }
}
