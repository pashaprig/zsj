import { z } from 'zod';

function emptyToUndefined(value: unknown): unknown {
  return value === '' ? undefined : value;
}

/** Every environment variable the app reads. Declared and validated only here. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  EMBEDDINGS_API_KEY: z.string().min(1),
  // Optional at boot and never defaulted: the auth module judges them «available» or «unavailable»
  // so a broken value closes sign-in while the public site keeps working (admin-login AC-03).
  ADMIN_PASSWORD_HASH: z.string().optional(),
  SESSION_SECRET: z.string().optional(),
  COVERS_DIR: z.string().min(1),
  // The site's public origin (cover-archive sad.md §7): absolute link-preview and alternate-language addresses.
  SITE_URL: z.string().url(),
  // Article search (sad.md §7). Strings from the environment are coerced; an empty string means «not set».
  SEARCH_MONTHLY_LIMIT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(50000)),
  SEARCH_MIN_SIMILARITY: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(1).default(0.35)),
  SUBSCRIPTION_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  ORDER_PHONE: z.preprocess(emptyToUndefined, z.string().optional()),
});

export type Env = z.infer<typeof envSchema>;

/** Parse an env source; throws a readable error listing every missing/invalid variable. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  return result.data;
}

/** Only what the migration scripts need (CI/CD runs them without the app's other secrets). */
export function getDatabaseUrl(source: Record<string, string | undefined> = process.env): string {
  return envSchema.pick({ DATABASE_URL: true }).parse(source).DATABASE_URL;
}

let cached: Env | undefined;

/** Lazily validated process env — fails fast on first use, not at build time. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
