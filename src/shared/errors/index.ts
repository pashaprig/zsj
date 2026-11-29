/** Machine-readable extra facts an error carries to the client (e.g. which Issue holds a number). */
export type ErrorDetails = Record<string, unknown>;

/** Shared by every loaded copy of this module — the production build loads it more than once. */
const BRAND = Symbol.for('zsj.shared.AppError');

/**
 * Base class for every expected (domain) error. `code` is stable and machine-readable.
 * `instanceof` is decided by the brand + `code`, not by class identity: the startup hook builds the
 * process-wide use cases from its own bundle, so their errors come from another copy of these classes.
 */
export class AppError extends Error {
  /** The `code` every instance of this class carries; undefined on the base class (any code). */
  static readonly code: string | undefined = undefined;

  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: ErrorDetails,
  ) {
    super(message);
    this.name = new.target.name;
    Object.defineProperty(this, BRAND, { value: true });
  }

  static [Symbol.hasInstance](value: unknown): boolean {
    if (typeof value !== 'object' || value === null || !(BRAND in value)) return false;
    return this.code === undefined || (value as { code?: unknown }).code === this.code;
  }
}

export class NotFoundError extends AppError {
  static override readonly code = 'not_found';
  constructor(message = 'Not found') {
    super('not_found', message, 404);
  }
}

export class ValidationError extends AppError {
  static override readonly code = 'validation_error';
  constructor(message = 'Invalid input', details?: ErrorDetails) {
    super('validation_error', message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  static override readonly code = 'unauthorized';
  constructor(message = 'Unauthorized') {
    super('unauthorized', message, 401);
  }
}

/** The request clashes with what exists: a held number, a taken language, a published variant (409). */
export class ConflictError extends AppError {
  static override readonly code = 'conflict';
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
