import { describe, expect, it } from 'vitest';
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
