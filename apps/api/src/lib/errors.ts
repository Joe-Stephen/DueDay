export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  public constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function badRequest(message: string, code = "BAD_REQUEST"): AppError {
  return new AppError(400, code, message);
}

export function unauthorized(message: string, code = "UNAUTHORIZED"): AppError {
  return new AppError(401, code, message);
}

export function notFound(message = "Resource not found", code = "NOT_FOUND"): AppError {
  return new AppError(404, code, message);
}

export function conflict(message: string, code = "CONFLICT"): AppError {
  return new AppError(409, code, message);
}

export function tooManyRequests(message: string, code = "RATE_LIMITED"): AppError {
  return new AppError(429, code, message);
}

export function serviceUnavailable(message: string, code = "SERVICE_UNAVAILABLE"): AppError {
  return new AppError(503, code, message);
}
