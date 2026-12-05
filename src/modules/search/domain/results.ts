// Result shaping (AC-01, AC-04, AC-05): best passage per article, similarity bar, at most 10, closest first.
export const MAX_HITS = 10;

export type ScoredPassage = { articleId: string; content: string; similarity: number };
export type Hit = { articleId: string; excerpt: string };

export function shapeHits(rows: readonly ScoredPassage[], bar: number): Hit[] {
  const best = new Map<string, ScoredPassage>();
  for (const row of rows) {
    const current = best.get(row.articleId);
    if (!current || row.similarity > current.similarity) best.set(row.articleId, row);
  }
  return [...best.values()]
    .filter((row) => row.similarity >= bar)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, MAX_HITS)
    .map((row) => ({ articleId: row.articleId, excerpt: row.content }));
}

// Only the Ukrainian version falls back to Russian-variant passages, and only when nothing matched.
export function wantsFallback(language: 'uk' | 'ru', hits: readonly Hit[]): boolean {
  return language === 'uk' && hits.length === 0;
}
