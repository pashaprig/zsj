// Public API of the `search` module. Everything outside the module imports only from here (ADR-0004).
// Isomorphic: pure domain rules and types only.
import type { Language } from '@/modules/issues';

export { QUESTION_MAX_LENGTH, checkQuestion, type QuestionCheck } from './domain/question';
export { cutPassages, type Passage, type PassageBlock } from './domain/passages';
export { MAX_HITS, shapeHits, wantsFallback, type Hit, type ScoredPassage } from './domain/results';
export { kyivMonth } from './domain/month';

export type SearchHit = { articleId: string; excerpt: string };
export type SearchFound = { kind: 'found'; language: Language; fallback: boolean; hits: SearchHit[] };
export type SearchOutcome =
  | { kind: 'invalid_question' }
  | { kind: 'too_many' }
  | { kind: 'unavailable' }
  | { kind: 'nothing' }
  | SearchFound;
