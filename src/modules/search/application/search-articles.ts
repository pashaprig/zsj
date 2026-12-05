// Search by meaning (AC-01–AC-05, ADR-0005): question rule → address window → monthly count → provider → index.
// The question is never stored or logged; log events name only the kind.
import type { Language } from '@/modules/issues';
import type { Embedder } from '@/shared/embeddings';
import { kyivMonth } from '../domain/month';
import { checkQuestion } from '../domain/question';
import { MAX_HITS, shapeHits, wantsFallback } from '../domain/results';
import type { MinuteWindow, MonthlyCount, PassageIndex } from './ports';

export type SearchInput = { language: Language; question: string; addressKey: string };

export type SearchHit = { articleId: string; excerpt: string };
export type SearchOutcome =
  | { kind: 'invalid_question' }
  | { kind: 'too_many' }
  | { kind: 'unavailable' }
  | { kind: 'nothing' }
  | { kind: 'found'; language: Language; fallback: boolean; hits: SearchHit[] };

export type SearchEvent = 'address_limit_hit' | 'monthly_limit_reached' | 'provider_failure';

export type SearchDeps = {
  embedder: Embedder;
  index: PassageIndex;
  count: MonthlyCount;
  window: MinuteWindow;
  now: () => Date;
  monthlyLimit: number;
  minSimilarity: number;
  log: (event: SearchEvent) => void;
};

// Passages of one article can fill the top rows, so read more than the cap before shaping.
const READ_LIMIT = MAX_HITS * 3;

export async function searchArticles(input: SearchInput, deps: SearchDeps): Promise<SearchOutcome> {
  const check = checkQuestion(input.question);
  if (!check.valid) return { kind: 'invalid_question' };

  const now = deps.now();
  if (!deps.window.allow(input.addressKey, now.getTime())) {
    deps.log('address_limit_hit');
    return { kind: 'too_many' };
  }
  if (!(await deps.count.tryCount(kyivMonth(now), deps.monthlyLimit))) {
    deps.log('monthly_limit_reached');
    return { kind: 'unavailable' };
  }

  let vector: number[];
  try {
    vector = (await deps.embedder.embed([check.text]))[0]!;
  } catch {
    deps.log('provider_failure');
    return { kind: 'unavailable' };
  }

  const own = shapeHits(await deps.index.nearest(input.language, vector, READ_LIMIT), deps.minSimilarity);
  if (own.length > 0) return { kind: 'found', language: input.language, fallback: false, hits: own };
  if (!wantsFallback(input.language, own)) return { kind: 'nothing' };

  const ru = shapeHits(await deps.index.nearest('ru', vector, READ_LIMIT), deps.minSimilarity);
  return ru.length > 0 ? { kind: 'found', language: 'ru', fallback: true, hits: ru } : { kind: 'nothing' };
}
