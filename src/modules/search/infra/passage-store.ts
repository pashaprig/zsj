import { inArray, sql } from 'drizzle-orm';
import { newId } from '@/shared/ids';
import type { PassageIndex, PassageWriter } from '../application/ports';
import { passage } from './schema';
import type { SearchDb } from './monthly-count';

type PassageTx = Pick<SearchDb, 'insert' | 'delete'>;

const literal = (v: number[]) => `[${v.join(',')}]`;

export function createPassageStore(db: SearchDb): PassageIndex & PassageWriter {
  return {
    async nearest(language, vector, limit) {
      const v = literal(vector);
      const res = await db.execute(sql`
        SELECT article_id, content, similarity FROM (
          SELECT DISTINCT ON (article_id) article_id, content,
            1 - (embedding <=> ${v}::vector) AS similarity
          FROM passage
          WHERE language = ${language}
          ORDER BY article_id, embedding <=> ${v}::vector
        ) best
        ORDER BY similarity DESC
        LIMIT ${limit}`);
      return (
        (res as unknown as { rows: unknown[] }).rows as {
          article_id: string;
          content: string;
          similarity: number | string;
        }[]
      ).map((r) => ({
        articleId: r.article_id,
        content: r.content,
        similarity: Number(r.similarity),
      }));
    },

    async replace(tx, articleIds, rows) {
      const t = tx as PassageTx;
      if (articleIds.length > 0) await t.delete(passage).where(inArray(passage.articleId, articleIds));
      if (rows.length > 0) await t.insert(passage).values(rows.map((r) => ({ id: newId(), ...r })));
    },
  };
}
