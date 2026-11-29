/** Machine-readable extra facts an error carries to the client (e.g. which Issue holds a number). */
export type ErrorDetails = Record<string, unknown>;

/** Base class for every expected (domain) error. `code` is stable and machine-readable. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: ErrorDetails,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super('not_found', message, 404);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid input', details?: ErrorDetails) {
    super('validation_error', message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super('unauthorized', message, 401);
  }
}

/** The request clashes with what exists: a held number, a taken language, a published variant (409). */
export class ConflictError extends AppError {
  constructor(message = 'Conflict', details?: ErrorDetails) {
    super('conflict', message, 409, details);
  }
}

export type ErrorEnvelope = { error: { code: string; message: string; details?: ErrorDetails } };

/** Map any thrown value to the JSON error envelope + HTTP status. Never leaks internals. */
export function toErrorResponse(err: unknown): { status: number; body: ErrorEnvelope } {
  if (err instanceof AppError) {
    const error: ErrorEnvelope['error'] = { code: err.code, message: err.message };
    if (err.details !== undefined) error.details = err.details;
    return { status: err.status, body: { error } };
  }
  return { status: 500, body: { error: { code: 'internal_error', message: 'Internal error' } } };
}
