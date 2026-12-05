import { describe, expect, it, vi } from 'vitest';
import type { Embedder } from '@/shared/embeddings';
import { createFakeEmbedder } from '../../../../tests/helpers/fake-embedder';
import { cutPassages } from '../domain/passages';
import { buildPassages, type PassageSource } from './build-passages';

const body = (n: number): PassageSource['body'] =>
  Array.from({ length: n }, (_, i) => ({
    kind: 'paragraph' as const,
    text: `First sentence ${i}. Second sentence ${i}.`,
  }));

function spyEmbedder(dimensions = 4) {
  const inner = createFakeEmbedder(dimensions);
  const embed = vi.fn((texts: string[]) => inner.embed(texts));
  const embedder: Embedder = { model: inner.model, dimensions, embed };
  return { embedder, embed };
}

describe('buildPassages', () => {
  it('cuts each article, embeds the embed texts, and returns one row per passage with the model', async () => {
    const { embedder } = spyEmbedder();
    const articles: PassageSource[] = [
      { articleId: 'a1', language: 'uk', title: 'Title A', body: body(2) },
      { articleId: 'r1', language: 'ru', title: 'Title R', body: body(1) },
    ];
    const rows = await buildPassages(articles, embedder);

    const expected = articles.flatMap((a) =>
      cutPassages(a.title, a.body).map((p) => ({ a, p })),
    );
    expect(rows).toHaveLength(expected.length);
    const vectors = await embedder.embed(expected.map((e) => e.p.embedText));
    expect(rows).toEqual(
      expected.map((e, i) => ({
        articleId: e.a.articleId,
        language: e.a.language,
        content: e.p.content,
        embedding: vectors[i],
        model: 'fake-embedder',
      })),
    );
  });

  it('embeds in batches of at most 100 texts, keeping the order', async () => {
    const { embedder, embed } = spyEmbedder();
    const rows = await buildPassages([{ articleId: 'a', language: 'uk', title: 'T', body: body(1200) }], embedder);
    expect(rows).toHaveLength(1200);
    expect(embed.mock.calls.length).toBeGreaterThan(1);
    for (const [texts] of embed.mock.calls) expect(texts.length).toBeLessThanOrEqual(100);
    const sent = embed.mock.calls.flatMap(([texts]) => texts);
    expect(sent).toEqual(cutPassages('T', body(1200)).map((p) => p.embedText));
  });

  it('returns no rows and makes no provider call for no articles', async () => {
    const { embedder, embed } = spyEmbedder();
    expect(await buildPassages([], embedder)).toEqual([]);
    expect(embed).not.toHaveBeenCalled();
  });

  it('lets a provider failure propagate (publishing decides what to do)', async () => {
    const embedder: Embedder = {
      model: 'm',
      dimensions: 4,
      embed: async () => {
        throw new Error('provider down');
      },
    };
    await expect(
      buildPassages([{ articleId: 'a', language: 'uk', title: 'T', body: body(1) }], embedder),
    ).rejects.toThrow('provider down');
  });
});
