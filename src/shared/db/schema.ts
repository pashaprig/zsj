/**
 * Schema barrel: re-exports every module's tables (src/modules/<m>/infra/schema.ts).
 * drizzle-kit reads this file to generate migrations.
 */
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export { adminSession } from '@/modules/auth/infra/schema';
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export {
  article,
  articleAddress,
  articleTag,
  issue,
  issueNumber,
  issueVariant,
  tag,
} from '@/modules/issues/infra/schema';
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export { variantPreview } from '@/modules/ingest/infra/schema';
// eslint-disable-next-line no-restricted-imports -- the schema barrel is the one sanctioned reach into infra (CLAUDE.md DB)
export { passage, searchMonth } from '@/modules/search/infra/schema';
