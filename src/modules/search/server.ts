// Server-only public API of the `search` module: use cases wired to the database and the embeddings provider.
// Never import from a client component (ADR-0004: `@/modules/search` is isomorphic, `/server` is not).
import type { PassageSource } from './application/build-passages';
import type { PassageRow, SearchTx } from './application/ports';
import type { SearchInput, SearchOutcome } from './application/search-articles';
import { build, search, writer } from './infra/compose';

export type { PassageRow, PassageSource, SearchInput, SearchOutcome };

/** Search by meaning in the page's language (flow 1, AC-01–AC-05, AC-03b). The question is recorded nowhere. */
export const searchArticles = (input: SearchInput): Promise<SearchOutcome> => search(input);

/** Cut and embed articles' passages, in batches; call outside any transaction (publish flow). */
export const buildPassages = (articles: PassageSource[]): Promise<PassageRow[]> => build(articles);

/** Replace the passages of these articles inside the publish transaction. */
export const writePassages = (tx: SearchTx, articleIds: string[], rows: PassageRow[]): Promise<void> =>
  writer().replace(tx, articleIds, rows);
