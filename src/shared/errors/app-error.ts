export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    options: { statusCode?: number; code?: string; details?: unknown } = {}
  ) {
    const normalizedMessage = message.trim() || "Application error.";

    super(normalizedMessage);

    this.name = "AppError";
    this.statusCode = normalizeStatusCode(options.statusCode);
    this.code = options.code?.trim() || "APP_ERROR";
    this.details = options.details;

    Object.setPrototypeOf(this, AppError.prototype);
  }
}

function normalizeStatusCode(statusCode?: number) {
  if (!statusCode) {
    return 500;
  }

  if (statusCode < 400 || statusCode > 599) {
    return 500;
  }

  return statusCode;
}