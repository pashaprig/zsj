import { describe, expect, it, vi } from 'vitest';
import { EmbedderUnavailable, type Embedder } from '@/shared/embeddings';
import { kyivMonth } from '../domain/month';
import type { MinuteWindow, MonthlyCount, NearestPassage, PassageIndex } from './ports';
import { searchArticles, type SearchDeps } from './search-articles';

const ADDR = '203.0.113.5';
const NOW = new Date('2026-03-31T22:30:00Z'); // 01:30 on 1 April in Kyiv
const VECTOR = [0.1, 0.2, 0.3];
const MARKER = 'test-marker-question-7f3a';

type Calls = string[];

function setup(
  opts: {
    window?: boolean;
    count?: boolean;
    embed?: () => Promise<number[][]>;
    uk?: NearestPassage[];
    ru?: NearestPassage[];
  } = {},
) {
  const calls: Calls = [];
  const embedder: Embedder & { embed: ReturnType<typeof vi.fn> } = {
    model: 'fake-embedder',
    dimensions: 3,
    embed: vi.fn(async (texts: string[]) => {
      calls.push('embed');
      return opts.embed ? opts.embed() : texts.map(() => VECTOR);
    }),
  };
  const window: MinuteWindow & { allow: ReturnType<typeof vi.fn> } = {
    allow: vi.fn(() => {
      calls.push('window');
      return opts.window ?? true;
    }),
  };
  const count: MonthlyCount & { tryCount: ReturnType<typeof vi.fn> } = {
    tryCount: vi.fn(async () => {
      calls.push('count');
      return opts.count ?? true;
    }),
  };
  const index: PassageIndex & { nearest: ReturnType<typeof vi.fn> } = {
    nearest: vi.fn(async (language: 'uk' | 'ru') => {
      calls.push(`nearest:${language}`);
      return (language === 'uk' ? opts.uk : opts.ru) ?? [];
    }),
  };
  const log = vi.fn();
  const deps: SearchDeps = {
    embedder,
    index,
    count,
    window,
    now: () => NOW,
    monthlyLimit: 1000,
    minSimilarity: 0.5,
    log,
  };
  const search = (question: string, language: 'uk' | 'ru' = 'uk') =>
    searchArticles({ language, question, addressKey: ADDR }, deps);
  return { calls, embedder, window, count, index, log, search };
}

describe('searchArticles — order of checks and refusals', () => {
  it.each([
    ['empty', ''],
    ['only spaces', '    '],
    ['only punctuation', '?!… -- ,'],
    ['201 characters', 'а'.repeat(201)],
  ])('an invalid question (%s) is refused before the window, the count and the provider', async (_n, q) => {
    const s = setup();
    expect(await s.search(q)).toEqual({ kind: 'invalid_question' });
    expect(s.window.allow).not.toHaveBeenCalled();
    expect(s.count.tryCount).not.toHaveBeenCalled();
    expect(s.embedder.embed).not.toHaveBeenCalled();
    expect(s.index.nearest).not.toHaveBeenCalled();
  });

  it('a refused address gets too_many; the count, the provider and the index are untouched', async () => {
    const s = setup({ window: false });
    expect(await s.search('як знизити тиск')).toEqual({ kind: 'too_many' });
    expect(s.calls).toEqual(['window']);
    expect(s.log).toHaveBeenCalledTimes(1);
  });

  it('the monthly limit gives unavailable with no provider call', async () => {
    const s = setup({ count: false });
    expect(await s.search('як знизити тиск')).toEqual({ kind: 'unavailable' });
    expect(s.calls).toEqual(['window', 'count']);
    expect(s.embedder.embed).not.toHaveBeenCalled();
    expect(s.log).toHaveBeenCalledTimes(1);
  });

  it('a provider failure gives unavailable and the count stays taken', async () => {
    const s = setup({
      embed: async () => {
        throw new EmbedderUnavailable('timeout');
      },
    });
    expect(await s.search('як знизити тиск')).toEqual({ kind: 'unavailable' });
    expect(s.calls).toEqual(['window', 'count', 'embed']);
    expect(s.count.tryCount).toHaveBeenCalledTimes(1);
    expect(s.index.nearest).not.toHaveBeenCalled();
    expect(s.log).toHaveBeenCalledTimes(1);
  });

  it('any thrown error from the provider gives unavailable', async () => {
    const s = setup({
      embed: async () => {
        throw new Error('boom');
      },
    });
    expect(await s.search('як знизити тиск')).toEqual({ kind: 'unavailable' });
  });

  it('a valid question passes window → count → embed → nearest, in that order', async () => {
    const s = setup();
    await s.search('як знизити тиск', 'ru');
    expect(s.calls).toEqual(['window', 'count', 'embed', 'nearest:ru']);
  });

  it('keys the window by the address key and the clock, counts the Kyiv month under the limit', async () => {
    const s = setup();
    await s.search('тиск');
    expect(s.window.allow).toHaveBeenCalledWith(ADDR, NOW.getTime());
    expect(s.count.tryCount).toHaveBeenCalledWith(kyivMonth(NOW), 1000);
    expect(kyivMonth(NOW)).toBe('2026-04-01');
  });

  it('embeds the trimmed question once, and reads at least MAX_HITS articles of the page language', async () => {
    const s = setup();
    await s.search('  тиск  ', 'ru');
    expect(s.embedder.embed).toHaveBeenCalledWith(['тиск']);
    const [language, vector, limit] = s.index.nearest.mock.calls[0]!;
    expect(language).toBe('ru');
    expect(vector).toEqual(VECTOR);
    expect(limit).toBeGreaterThanOrEqual(10);
  });
});

describe('searchArticles — logging', () => {
  it('logs a kind only: no question text in any log call, on every path', async () => {
    for (const opts of [
      { window: false },
      { count: false },
      {
        embed: async () => {
          throw new EmbedderUnavailable(MARKER);
        },
      },
      {},
    ]) {
      const s = setup(opts);
      await s.search(MARKER);
      expect(JSON.stringify(s.log.mock.calls)).not.toContain(MARKER);
      for (const call of s.log.mock.calls) expect(typeof call[0]).toBe('string');
    }
  });
});

describe('searchArticles — outcome', () => {
  const p = (articleId: string, similarity: number): NearestPassage => ({
    articleId,
    content: `excerpt of ${articleId}`,
    similarity,
  });

  it('uk page with uk hits over the bar: found, not fallback, one embed call', async () => {
    const s = setup({ uk: [p('a', 0.9), p('b', 0.6), p('c', 0.4)] });
    expect(await s.search('тиск')).toEqual({
      kind: 'found',
      language: 'uk',
      fallback: false,
      hits: [
        { articleId: 'a', excerpt: 'excerpt of a' },
        { articleId: 'b', excerpt: 'excerpt of b' },
      ],
    });
    expect(s.index.nearest).toHaveBeenCalledTimes(1);
  });

  it('uk page, uk under the bar, ru over it: found in ru with the same vector, one embed call', async () => {
    const s = setup({ uk: [p('a', 0.3)], ru: [p('r1', 0.7), p('r2', 0.2)] });
    expect(await s.search('тиск')).toEqual({
      kind: 'found',
      language: 'ru',
      fallback: true,
      hits: [{ articleId: 'r1', excerpt: 'excerpt of r1' }],
    });
    expect(s.embedder.embed).toHaveBeenCalledTimes(1);
    expect(s.calls).toEqual(['window', 'count', 'embed', 'nearest:uk', 'nearest:ru']);
    expect(s.index.nearest.mock.calls[1]![1]).toEqual(s.index.nearest.mock.calls[0]![1]);
  });

  it('ru page with nothing over the bar: nothing, and no uk fallback', async () => {
    const s = setup({ ru: [p('r', 0.2)], uk: [p('a', 0.9)] });
    expect(await s.search('тиск', 'ru')).toEqual({ kind: 'nothing' });
    expect(s.calls).toEqual(['window', 'count', 'embed', 'nearest:ru']);
  });

  it('uk page with nothing in uk or ru: nothing', async () => {
    const s = setup({ uk: [p('a', 0.1)], ru: [p('r', 0.1)] });
    expect(await s.search('тиск')).toEqual({ kind: 'nothing' });
  });
});
