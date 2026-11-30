import { describe, expect, it } from 'vitest';
import { createDb } from './index';

describe('createDb (admin-login review 2026-11-28 F7)', () => {
  it('gives up connecting after a few seconds instead of the OS TCP timeout', () => {
    const db = createDb('postgres://u:p@127.0.0.1:1/db') as unknown as {
      $client: { options: { connectionTimeoutMillis?: number } };
    };
    const timeout = db.$client.options.connectionTimeoutMillis;
    expect(timeout).toBeGreaterThan(0);
    expect(timeout).toBeLessThanOrEqual(10_000);
  });
});
