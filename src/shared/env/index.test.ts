import { describe, expect, it } from 'vitest';
import { parseEnv } from './index';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  EMBEDDINGS_API_KEY: 'k',
  COVERS_DIR: './covers',
};

describe('parseEnv — auth configuration is optional at boot (admin-login AC-03)', () => {
  it('parses with neither ADMIN_PASSWORD_HASH nor SESSION_SECRET set, substituting nothing', () => {
    const env = parseEnv(base);
    expect(env.ADMIN_PASSWORD_HASH).toBeUndefined();
    expect(env.SESSION_SECRET).toBeUndefined();
  });

  it('passes a short secret or an unreadable hash through for the auth module to judge', () => {
    const env = parseEnv({ ...base, ADMIN_PASSWORD_HASH: 'scrypt:abc', SESSION_SECRET: 'short' });
    expect(env.ADMIN_PASSWORD_HASH).toBe('scrypt:abc');
    expect(env.SESSION_SECRET).toBe('short');
  });
});
