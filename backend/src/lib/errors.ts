export type ErrorCode =
  | 'invalid_request'
  | 'unsupported_provider'
  | 'invalid_token'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'validation_failed'
  | 'conflict'
  | 'rate_limited'
  | 'service_unavailable'
  | 'internal';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  invalid_request: 400,
  unsupported_provider: 400,
  invalid_token: 401,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 400,
  conflict: 409,
  rate_limited: 429,
  service_unavailable: 503,
  internal: 500,
};

export interface ErrorDetail {
  path: string;
  message: string;
}

/** An error that carries an HTTP status and a stable machine-readable code. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: ErrorDetail[] | undefined;
  /** Set when the error should also clear the session cookies. */
  readonly clearSession: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    options: {details?: ErrorDetail[]; clearSession?: boolean; cause?: unknown} = {},
  ) {
    super(message, options.cause === undefined ? undefined : {cause: options.cause});
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.details = options.details;
    this.clearSession = options.clearSession ?? false;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
