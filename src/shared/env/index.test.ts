import { describe, expect, it } from 'vitest';
import { parseEnv } from './index';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  EMBEDDINGS_API_KEY: 'k',
  COVERS_DIR: './covers',
  SITE_URL: 'https://zsj.example',
};

describe('parseEnv — article-search configuration', () => {
  it('applies the documented defaults when nothing is set', () => {
    const env = parseEnv(base);
    expect(env.SEARCH_MONTHLY_LIMIT).toBe(50000);
    expect(env.SEARCH_MIN_SIMILARITY).toBe(0.35);
    expect(env.SUBSCRIPTION_URL).toBeUndefined();
    expect(env.ORDER_PHONE).toBeUndefined();
  });

  it('parses explicit values from strings', () => {
    const env = parseEnv({
      ...base,
      SEARCH_MONTHLY_LIMIT: '1200',
      SEARCH_MIN_SIMILARITY: '0.5',
      SUBSCRIPTION_URL: 'https://example.com/subscribe',
      ORDER_PHONE: '+380 44 123 45 67',
    });
    expect(env.SEARCH_MONTHLY_LIMIT).toBe(1200);
    expect(env.SEARCH_MIN_SIMILARITY).toBe(0.5);
    expect(env.SUBSCRIPTION_URL).toBe('https://example.com/subscribe');
    expect(env.ORDER_PHONE).toBe('+380 44 123 45 67');
  });

  it('turns empty SUBSCRIPTION_URL and ORDER_PHONE into undefined', () => {
    const env = parseEnv({ ...base, SUBSCRIPTION_URL: '', ORDER_PHONE: '' });
    expect(env.SUBSCRIPTION_URL).toBeUndefined();
    expect(env.ORDER_PHONE).toBeUndefined();
  });

  it('reads empty SEARCH_MONTHLY_LIMIT and SEARCH_MIN_SIMILARITY as not set: the defaults apply (review F3)', () => {
    const env = parseEnv({ ...base, SEARCH_MONTHLY_LIMIT: '', SEARCH_MIN_SIMILARITY: '' });
    expect(env.SEARCH_MONTHLY_LIMIT).toBe(50000);
    expect(env.SEARCH_MIN_SIMILARITY).toBe(0.35);
  });

  it('throws naming SEARCH_MONTHLY_LIMIT when it is not a positive integer', () => {
    expect(() => parseEnv({ ...base, SEARCH_MONTHLY_LIMIT: 'abc' })).toThrow(/SEARCH_MONTHLY_LIMIT/);
    expect(() => parseEnv({ ...base, SEARCH_MONTHLY_LIMIT: '0' })).toThrow(/SEARCH_MONTHLY_LIMIT/);
  });

  it('throws naming SEARCH_MIN_SIMILARITY when it is outside 0..1', () => {
    expect(() => parseEnv({ ...base, SEARCH_MIN_SIMILARITY: '1.5' })).toThrow(/SEARCH_MIN_SIMILARITY/);
    expect(() => parseEnv({ ...base, SEARCH_MIN_SIMILARITY: 'abc' })).toThrow(/SEARCH_MIN_SIMILARITY/);
  });

  it('throws naming SUBSCRIPTION_URL when it is not a URL', () => {
    expect(() => parseEnv({ ...base, SUBSCRIPTION_URL: 'not a url' })).toThrow(/SUBSCRIPTION_URL/);
  });
});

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

describe('parseEnv — cover-archive SITE_URL', () => {
  it('reads SITE_URL', () => {
    expect(parseEnv(base).SITE_URL).toBe('https://zsj.example');
  });

  it('rejects a missing or non-URL SITE_URL, naming it', () => {
    expect(() => parseEnv({ ...base, SITE_URL: undefined })).toThrow(/SITE_URL/);
    expect(() => parseEnv({ ...base, SITE_URL: 'not a url' })).toThrow(/SITE_URL/);
  });
});
