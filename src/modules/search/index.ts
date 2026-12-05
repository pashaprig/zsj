// Public API of the `search` module. Everything outside the module imports only from here (ADR-0004).
// Isomorphic: pure domain rules and types only.

export { QUESTION_MAX_LENGTH, checkQuestion, type QuestionCheck } from './domain/question';
export { cutPassages, type Passage, type PassageBlock } from './domain/passages';
export { MAX_HITS, shapeHits, wantsFallback, type Hit, type ScoredPassage } from './domain/results';
export { kyivMonth } from './domain/month';

export type { SearchHit, SearchInput, SearchOutcome } from './application/search-articles';
