/** Search wired to its infra (sad.md §5): Drizzle adapters, the OpenAI Embedder, one process-wide minute window. */
import { getDb } from '@/shared/db';
import { createOpenAiEmbedder } from '@/shared/embeddings/openai';
import { getEnv } from '@/shared/env';
import { buildPassages, type PassageSource } from '../application/build-passages';
import type { PassageWriter } from '../application/ports';
import { searchArticles, type SearchDeps, type SearchInput } from '../application/search-articles';
import { createMinuteWindow } from './minute-window';
import { createMonthlyCount } from './monthly-count';
import { createPassageStore } from './passage-store';

const SEARCH_TIMEOUT_MS = 5_000; // a Reader is waiting
const PUBLISH_TIMEOUT_MS = 60_000; // per batch while publishing

const KEY = Symbol.for('zsj.search');
type Search = {
  deps: SearchDeps;
  writer: PassageWriter;
  build: (articles: PassageSource[]) => ReturnType<typeof buildPassages>;
};
type WithSearch = typeof globalThis & { [KEY]?: Search };

/** One JSON line per event on stdout (journald); the event kind only, never question text. */
const log: SearchDeps['log'] = (event) =>
  console.log(JSON.stringify({ ts: new Date().toISOString(), event: `search_${event}` }));

function getSearch(): Search {
  const g = globalThis as WithSearch;
  if (g[KEY]) return g[KEY];
  const env = getEnv();
  const db = getDb();
  const store = createPassageStore(db);
  const publishEmbedder = createOpenAiEmbedder({ apiKey: env.EMBEDDINGS_API_KEY, timeoutMs: PUBLISH_TIMEOUT_MS });
  g[KEY] = {
    deps: {
      embedder: createOpenAiEmbedder({ apiKey: env.EMBEDDINGS_API_KEY, timeoutMs: SEARCH_TIMEOUT_MS }),
      index: store,
      count: createMonthlyCount(db),
      window: createMinuteWindow(),
      now: () => new Date(),
      monthlyLimit: env.SEARCH_MONTHLY_LIMIT,
      minSimilarity: env.SEARCH_MIN_SIMILARITY,
      log,
    },
    writer: store,
    build: (articles) => buildPassages(articles, publishEmbedder),
  };
  return g[KEY];
}

export const search = (input: SearchInput) => searchArticles(input, getSearch().deps);
export const build = (articles: PassageSource[]) => getSearch().build(articles);
export const writer = (): PassageWriter => getSearch().writer;
