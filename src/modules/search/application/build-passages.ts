// Passage building for publishing (T15): cut, embed in batches, outside any transaction.
// Never touches the monthly search count (spec §6).
import type { Language } from '@/modules/issues';
import type { Embedder } from '@/shared/embeddings';
import { cutPassages, type PassageBlock } from '../domain/passages';
import type { PassageRow } from './ports';

export type PassageSource = { articleId: string; language: Language; title: string; body: PassageBlock[] };

const BATCH = 100;

export async function buildPassages(articles: PassageSource[], embedder: Embedder): Promise<PassageRow[]> {
  const cut = articles.flatMap((a) => cutPassages(a.title, a.body).map((p) => ({ a, p })));
  const vectors: number[][] = [];
  for (let i = 0; i < cut.length; i += BATCH) {
    vectors.push(...(await embedder.embed(cut.slice(i, i + BATCH).map((c) => c.p.embedText))));
  }
  return cut.map(({ a, p }, i) => ({
    articleId: a.articleId,
    language: a.language,
    content: p.content,
    embedding: vectors[i]!,
    model: embedder.model,
  }));
}
