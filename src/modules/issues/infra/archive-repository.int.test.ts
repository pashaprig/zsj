import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedArticles } from '../../../../tests/helpers/seed-articles';
import { seedVisibilityMix, type VisibilityMix } from '../../../../tests/helpers/seed-issues';
import { createArchiveRepository } from './archive-repository';

const k = (year: number, low: number, high = low) => ({ year, low, high });

describe('archive read repository — QG-1 visibility (AC-01, AC-07, AC-08)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let repo: ReturnType<typeof createArchiveRepository>;
  let mix: VisibilityMix;

  beforeAll(async () => {
    t = await createTestDb();
    repo = createArchiveRepository(t.db);
    mix = await seedVisibilityMix(t.db);
  });
  afterAll(() => t.close());

  it('lists only years with a Published variant of the language, newest first', async () => {
    expect(await repo.publishedYears('ru')).toEqual([2026, 2025, 2021]);
    expect(await repo.publishedYears('uk')).toEqual([2026]);
  });

  it('lists only the Published variants of the language in a year (no unpublished, no other language)', async () => {
    const ru = await repo.publishedVariantsOfYear('ru', 2026);
    expect(ru).toHaveLength(5);
    expect(ru).toEqual(
      expect.arrayContaining([k(2026, 7, 8), k(2026, 9), k(2026, 10), k(2026, 11), k(2026, 13)]),
    );
    expect(await repo.publishedVariantsOfYear('uk', 2026)).toEqual([k(2026, 13)]);
    expect(await repo.publishedVariantsOfYear('uk', 2024)).toEqual([]);
  });

  it('finds a Published variant by year and both numbers; unpublished, other-language and partial keys are null', async () => {
    expect(await repo.findPublishedVariant('ru', k(2026, 7, 8))).toEqual({
      variantId: mix.r78.variantIds.ru,
    });
    expect(await repo.findPublishedVariant('ru', k(2026, 7))).toBeNull();
    expect(await repo.findPublishedVariant('ru', k(2026, 12))).toBeNull();
    expect(await repo.findPublishedVariant('ru', k(2026, 14))).toBeNull();
    expect(await repo.findPublishedVariant('uk', k(2026, 11))).toBeNull();
    expect(await repo.findPublishedVariant('uk', k(2021, 3))).toBeNull();
  });

  it('returns a variant’s articles in paper order', async () => {
    const variantId = mix.r9.variantIds.ru!;
    const titles = (await repo.articlesOf(variantId))
      .sort((a, b) => a.position - b.position)
      .map((a) => a.title);
    expect(titles).toEqual(['Test article 1', 'Test article 2', 'Test article 3']);
  });

  it('previous/next skip unpublished and other-language variants and cross years', async () => {
    expect(await repo.neighbours('ru', k(2026, 11))).toEqual({ previous: k(2026, 10), next: k(2026, 13) });
    expect(await repo.neighbours('ru', k(2026, 9))).toEqual({ previous: k(2026, 7, 8), next: k(2026, 10) });
    expect(await repo.neighbours('ru', k(2026, 7, 8))).toEqual({ previous: k(2025, 24), next: k(2026, 9) });
    expect(await repo.neighbours('ru', k(2025, 24))).toEqual({ previous: k(2021, 3), next: k(2026, 7, 8) });
    expect(await repo.neighbours('ru', k(2026, 13))).toEqual({ previous: k(2026, 11), next: null });
    expect(await repo.neighbours('uk', k(2026, 13))).toEqual({ previous: null, next: null });
  });

  it('an article of another language’s variant never appears in this variant’s list', async () => {
    await seedArticles(t.db, {
      variantId: mix.r13.variantIds.uk!,
      language: 'uk',
      articles: [{ title: 'Тест' }],
    });
    const titles = (await repo.articlesOf(mix.r13.variantIds.ru!)).map((a) => a.title);
    expect(titles).not.toContain('Тест');
  });
});
