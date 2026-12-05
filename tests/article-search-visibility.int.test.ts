import { afterAll, beforeAll, describe, expect, it } from 'vitest';
/* eslint-disable no-restricted-imports -- the test composes the public reads and search with real infra itself */
import { getArticlePage } from '@/modules/issues/application/article-page';
import { createArticleAdminReads } from '@/modules/issues/infra/article-admin-reads';
import { createArticlePageReader } from '@/modules/issues/infra/article-page-reader';
import { searchArticles, type SearchDeps } from '@/modules/search/application/search-articles';
import { createMinuteWindow } from '@/modules/search/infra/minute-window';
import { createMonthlyCount } from '@/modules/search/infra/monthly-count';
import { createPassageStore } from '@/modules/search/infra/passage-store';
/* eslint-enable no-restricted-imports */
import { slugify } from '@/modules/issues';
import { seedAdminSession } from './helpers/auth-session';
import { createTestDb } from './helpers/db';
import { createFakeEmbedder } from './helpers/fake-embedder';
import { seedArticles, seedPassages } from './helpers/seed-articles';
import { SEEDED_PREVIEW_DOCUMENT, seedPreview } from './helpers/seed-preview';
import { seedIssue } from './helpers/seed-issues';

// T15 / AC-16 (QG-2): articles in an unpublished preview are never visible to Readers — not in search, not on
// article pages, not in any list (end lists, search cards) — neither for an unpublished variant nor for a
// published variant that has a replacement preview waiting.

describe('preview articles are invisible to Readers (AC-16)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const embedder = createFakeEmbedder(512);

  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  const previewArticle = (n: number, title: string, tags: string[], match: unknown = null) => ({
    ref: `a${n}`,
    title,
    body: [{ kind: 'paragraph' as const, text: `Previewonly sentence one ${n}. Previewonly sentence two ${n}.` }],
    tags,
    seoTitle: title,
    seoDescription: 'Previewonly description.',
    fragment: false,
    excluded: false,
    match,
  });

  it('search, article pages, cards and end lists show only the published articles while previews wait', async () => {
    // A published variant with two tagged articles and their passages.
    const pub = await seedIssue(t.db, { year: 3700, numbers: [1], variants: [{ language: 'ru', published: true }] });
    const pubVariant = pub.variantIds.ru!;
    const { articleIds, slugs } = await seedArticles(t.db, {
      variantId: pubVariant,
      language: 'ru',
      articles: [{ title: 'Published one', tags: ['Кашель'] }, { title: 'Published two', tags: ['Кашель'] }],
    });
    const [q] = await embedder.embed(['published passage']);
    await seedPassages(
      t.db,
      articleIds.map((articleId, i) => ({ articleId, language: 'ru' as const, content: `Published passage ${i}.`, embedding: q! })),
    );
    // Another Published variant sharing the tag, so «Similar articles» has candidates to leak into.
    const other = await seedIssue(t.db, { year: 3701, numbers: [1], variants: [{ language: 'ru', published: true }] });
    await seedArticles(t.db, { variantId: other.variantIds.ru!, language: 'ru', articles: [{ title: 'Other published', tags: ['Кашель'] }] });

    // An unpublished variant holding only a preview whose articles carry the same tag.
    const unpub = await seedIssue(t.db, { year: 3702, numbers: [1], variants: [{ language: 'ru' }] });
    const session = (await seedAdminSession(t.db, { secret: 'test-secret', storedPasswordValue: 'pw', signedInAt: new Date() })).row.id;
    await seedPreview(t.db, {
      variantId: unpub.variantIds.ru!,
      sessionId: session,
      document: {
        ...SEEDED_PREVIEW_DOCUMENT,
        articles: [previewArticle(1, 'Previewonly draft', ['Кашель']), previewArticle(2, 'Previewonly second', ['Кашель'])],
      },
    });
    // The published variant also has a replacement preview waiting (new titles, same tag).
    const replacement = await seedAdminSession(t.db, { secret: 'test-secret', storedPasswordValue: 'pw', signedInAt: new Date() });
    await seedPreview(t.db, {
      variantId: pubVariant,
      sessionId: replacement.row.id,
      document: {
        ...SEEDED_PREVIEW_DOCUMENT,
        articles: [
          previewArticle(1, 'Previewonly replaced', ['Кашель'], {
            articleId: articleIds[0]!,
            title: 'Published one',
            textChanged: true,
            addressChanged: true,
          }),
        ],
        removed: [{ articleId: articleIds[1]!, title: 'Published two' }],
      },
    });

    // Search: only published passages are found.
    const deps: SearchDeps = {
      embedder,
      index: createPassageStore(t.db),
      count: createMonthlyCount(t.db),
      window: createMinuteWindow(),
      now: () => new Date('2037-04-10T10:00:00Z'),
      monthlyLimit: 1000,
      minSimilarity: -1,
      log: () => {},
    };
    const found = await searchArticles({ language: 'ru', question: 'Previewonly sentence one', addressKey: '203.0.113.60' }, deps);
    expect(found.kind).toBe('found');
    const hits = found.kind === 'found' ? found.hits : [];
    expect(hits.map((h) => h.articleId).sort()).toEqual([...articleIds].sort());
    expect(hits.some((h) => h.excerpt.includes('Previewonly'))).toBe(false);

    // Article pages and end lists.
    const reader = createArticlePageReader(t.db);
    const page = await getArticlePage(reader, { language: 'ru', key: '3700-01', slug: slugs[0]! });
    expect(page.kind).toBe('page');
    if (page.kind !== 'page') return;
    expect(page.article.title).toBe('Published one');
    expect(page.article.more.map((m) => m.title)).toEqual(['Published two']);
    expect(page.article.similar.map((s) => s.title)).toEqual(['Other published']);
    const everyTitle = JSON.stringify(page.article);
    expect(everyTitle).not.toContain('Previewonly');

    // The preview's addresses lead nowhere, in the unpublished variant and in the replaced one.
    for (const [key, title] of [
      ['3702-01', 'Previewonly draft'],
      ['3702-01', 'Previewonly second'],
      ['3700-01', 'Previewonly replaced'],
    ] as const) {
      expect((await getArticlePage(reader, { language: 'ru', key, slug: slugify(title, 'ru') })).kind).toBe('not_found');
    }

    // Search cards of published ids only; nothing of the preview exists as an article to card.
    const cards = await reader.cardsFor(articleIds);
    expect(cards.map((c) => c.title)).toEqual(['Published one', 'Published two']);
    expect(await createArticleAdminReads(t.db).publishedArticlesOf(unpub.variantIds.ru!)).toEqual([]);
    const previewTitled = await t.client.query(`SELECT 1 FROM article WHERE title LIKE 'Previewonly%'`);
    expect(previewTitled.rows).toEqual([]);
    const previewPassages = await t.client.query(`SELECT 1 FROM passage WHERE content LIKE '%Previewonly%'`);
    expect(previewPassages.rows).toEqual([]);
  });
});
