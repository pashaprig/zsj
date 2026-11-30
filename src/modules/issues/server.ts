// Server-only public API of the `issues` module: use cases wired to the database, COVERS_DIR and sharp.
// Import from route handlers, server components, server actions and instrumentation — never from a client
// component (ADR-0004 amendment: `@/modules/<module>` is isomorphic, `@/modules/<module>/server` is not).
import type { StoredIssue, StoredVariant } from './application/admin-ports';
import type { AddVariantInput } from './application/add-variant';
import type { CreateIssueInput } from './application/create-issue';
import type { IssueList } from './application/list-issues';
import type { ReplaceCoverInput } from './application/replace-cover';
import { getIssuesAdmin } from './infra/compose';
import type { IssueTx } from './infra/issue-store';

export type { IssueTx };

/** Create an Issue with its Language variants and Covers (flow 1, AC-01–AC-04). */
export const createIssue = (input: CreateIssueInput): Promise<StoredIssue> => getIssuesAdmin().createIssue(input);

/** Add the other Language variant (flow 4, AC-05, AC-06). */
export const addVariant = (input: AddVariantInput) => getIssuesAdmin().addVariant(input);

/** Replace a variant's Cover (flow 3, AC-08). */
export const replaceCover = (input: ReplaceCoverInput): Promise<StoredVariant> => getIssuesAdmin().replaceCover(input);

/** Delete an unpublished variant; the last one takes its Issue (flow 2, AC-09, AC-10). */
export const deleteVariant = (
  variantId: string,
  confirmed?: { issueDeleted: boolean },
): Promise<{ issueDeleted: boolean }> => getIssuesAdmin().deleteVariant(variantId, confirmed);

/** The Admin list of Issues for the open year (flow 5, AC-07). */
export const listIssues = (openYear?: number): Promise<IssueList> => getIssuesAdmin().listIssues(openYear);

/** A Cover copy of any variant for the guarded Admin Cover route; null when unknown. */
export const readAdminCover = (variantId: string, size: string) => getIssuesAdmin().readAdminCover(variantId, size);

/** The publish lock for article-search (ADR-0006): runs `fn` with the variant row locked; NotFoundError when gone. */
export const withLockedVariant = <T>(variantId: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) =>
  getIssuesAdmin().withLockedVariant(variantId, fn);

/** Startup sweep of Cover files the database does not refer to (ADR-0002). */
export const sweepCovers = (): Promise<number> => getIssuesAdmin().sweepCovers();
