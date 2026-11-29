import { describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError, toErrorResponse } from './index';

describe('toErrorResponse', () => {
  it('maps ConflictError to 409 conflict and copies its details', () => {
    const err = new ConflictError('This Issue already exists', {
      reason: 'issue_exists',
      holder_key: '2026-07-08',
    });
    expect(toErrorResponse(err)).toEqual({
      status: 409,
      body: {
        error: {
          code: 'conflict',
          message: 'This Issue already exists',
          details: { reason: 'issue_exists', holder_key: '2026-07-08' },
        },
      },
    });
  });

  it('omits the details key when an error has none', () => {
    const { status, body } = toErrorResponse(new ConflictError('Conflict'));
    expect(status).toBe(409);
    expect(body.error).not.toHaveProperty('details');
  });

  it('keeps the envelope of the existing errors unchanged', () => {
    expect(toErrorResponse(new NotFoundError())).toEqual({
      status: 404,
      body: { error: { code: 'not_found', message: 'Not found' } },
    });
    expect(toErrorResponse(new UnauthorizedError('Session ended'))).toEqual({
      status: 401,
      body: { error: { code: 'unauthorized', message: 'Session ended' } },
    });
    expect(toErrorResponse(new ValidationError())).toEqual({
      status: 400,
      body: { error: { code: 'validation_error', message: 'Invalid input' } },
    });
  });

  it('lets ValidationError carry details', () => {
    const details = { fields: [{ field: 'year', rule: 'year_range' }], covers: [] };
    expect(toErrorResponse(new ValidationError('Invalid input', details)).body.error.details).toEqual(
      details,
    );
  });

  it('never leaks an unexpected error', () => {
    expect(toErrorResponse(new Error('db password is hunter2'))).toEqual({
      status: 500,
      body: { error: { code: 'internal_error', message: 'Internal error' } },
    });
  });
});

/**
 * The production build loads this module more than once: the startup hook builds the process-wide
 * IssuesAdmin from its own bundle, and the route handlers that reuse it map errors with their copy
 * (fix 2026-11-29-cross-bundle-errors). An error from one copy must be recognised by the other.
 */
describe('errors thrown by another loaded copy of this module', () => {
  async function otherCopy() {
    vi.resetModules();
    const copy = await import('./index');
    expect(copy.ConflictError).not.toBe(ConflictError);
    return copy;
  }

  it('maps them to their own status and code, not 500', async () => {
    const copy = await otherCopy();
    const err = new copy.ConflictError('This Issue already exists', { reason: 'issue_exists' });
    expect(toErrorResponse(err)).toEqual({
      status: 409,
      body: {
        error: {
          code: 'conflict',
          message: 'This Issue already exists',
          details: { reason: 'issue_exists' },
        },
      },
    });
    expect(toErrorResponse(new copy.ValidationError()).status).toBe(400);
  });

  it('keeps instanceof working per class across copies', async () => {
    const copy = await otherCopy();
    expect(new copy.ConflictError()).toBeInstanceOf(ConflictError);
    expect(new copy.NotFoundError()).toBeInstanceOf(NotFoundError);
    expect(new copy.NotFoundError()).not.toBeInstanceOf(ConflictError);
    expect(new copy.ValidationError()).not.toBeInstanceOf(UnauthorizedError);
    expect(new Error('plain')).not.toBeInstanceOf(ConflictError);
  });
});
