/**
 * Schema barrel: re-exports every module's tables (src/modules/<m>/infra/schema.ts).
 * drizzle-kit reads this file to generate migrations.
 */
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export { adminSession } from '@/modules/auth/infra/schema';
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export { issue, issueNumber, issueVariant } from '@/modules/issues/infra/schema';
