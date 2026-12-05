import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
/* eslint-disable no-restricted-imports -- the test composes the publish use cases with real infra itself */
import { checkPublish } from '@/modules/ingest/application/check-publish';
import { publishVariant } from '@/modules/ingest/application/publish-variant';
import { createPreviewStore } from '@/modules/ingest/infra/preview-store';
import type { StoredVariant } from '@/modules/issues/application/admin-ports';
import { getArticlePage } from '@/modules/issues/application/article-page';
import { createArticleAdminReads } from '@/modules/issues/infra/article-admin-reads';
import { createArticlePageReader } from '@/modules/issues/infra/article-page-reader';
import { replaceArticleSet } from '@/modules/issues/infra/article-set-writer';
import { createIssueListReader } from '@/modules/issues/infra/issue-list-reader';
import { createIssueStore, type IssueTx } from '@/modules/issues/infra/issue-store';
import { buildPassages } from '@/modules/search/application/build-passages';
import { searchArticles } from '@/modules/search/application/search-articles';
import { createMinuteWindow } from '@/modules/search/infra/minute-window';
import { createMonthlyCount } from '@/modules/search/infra/monthly-count';
import { createPassageStore } from '@/modules/search/infra/passage-store';
/* eslint-enable no-restricted-imports */
import { EmbedderUnavailable } from '@/shared/embeddings';
import { newId } from '@/shared/ids';
import { seedAdminSession } from './helpers/auth-session';
import { createTestDb } from './helpers/db';
import { createFakeEmbedder } from './helpers/fake-embedder';
import { seedArticles, seedPassages } from './helpers/seed-articles';
import { SEEDED_PREVIEW_DOCUMENT, seedPreview } from './helpers/seed-preview';
import { seedIssue } from './helpers/seed-issues';

// T15 — check and publish a variant all-or-nothing under the variant lock (AC-13, AC-14, AC-15, AC-15b, AC-16, AC-20).
//
// Expected production shapes (new, application layer; the session id is an argument, never read from cookies):
//   checkPublish(input: { variantId: string; sessionId: string }, deps: PublishDeps) -> Promise<PublishCheck>
//   publishVariant(input: { variantId: string; sessionId: string; version: string }, deps: PublishDeps) -> Promise<PublishResult>
//   PublishDeps = {
//     previews: Pick<PreviewStore, 'get' | 'delete'>;
//     variants: VariantLookup;                 // unknown or malformed variant id -> not_found
//     published: PublishedArticles;            // checkPublish: replaces is null when the variant has no published article
//     buildPassages: (articles: PassageSource[]) => Promise<PassageRow[]>;   // outside any transaction
//     withLockedVariant: <T>(variantId: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) => Promise<T>;
//     replaceArticleSet: (tx: IssueTx, input: ReplaceArticleSetInput) => Promise<ReplaceArticleSetResult>;
//     writePassages: (tx: IssueTx, articleIds: string[], rows: PassageRow[]) => Promise<void>;
//   }
//   (the use cases may need fewer of these; extra members are ignored. Passages of NEW articles are built before their
//    ids exist, so the use case must key them provisionally and re-key to the written ids before writePassages.)
//   type PublishCheck =
//     | { kind: 'no_preview' }
//     | { kind: 'blocked'; untagged: PreviewRef[]; seo: SeoFieldError[] }
//     | { kind: 'ready'; version: string; articles: number; replaces: null }
//     | { kind: 'ready'; version: string; articles: number; replaces: number; removed: number; addressesChanged: number };
//   type PublishResult =
//     | { ok: true; published: number; issueKey: string }
//     | { ok: false; code: 'validation_error'; untagged: PreviewRef[]; seo: SeoFieldError[] }
//     | { ok: false; code: 'conflict'; reason: 'preview_changed' }
//     | { ok: false; code: 'not_found' } | { ok: false; code: 'internal_error' };

describe('check and publish a variant (T15)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const embedder = createFakeEmbedder(512);
  const failingEmbedder = {
    ...embedder,
    embed: async (): Promise<number[][]> => {
      throw new EmbedderUnavailable('provider down');
    },
  };
  let year = 3600;
  let tagNo = 0;

  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  const realDeps = () => {
    const store = createIssueStore(t.db);
    const passages = createPassageStore(t.db);
    return {
      previews: createPreviewStore(t.db),
      variants: createIssueListReader(t.db),
      published: createArticleAdminReads(t.db),
      buildPassages: (articles: Parameters<typeof buildPassages>[0]) => buildPassages(articles, embedder),
      withLockedVariant: <T>(variantId: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) =>
        store.withLockedVariant(variantId, fn),
      replaceArticleSet: (...args: Parameters<typeof replaceArticleSet>) => replaceArticleSet(...args),
      writePassages: (tx: IssueTx, articleIds: string[], rows: Parameters<typeof passages.replace>[2]) =>
        passages.replace(tx, articleIds, rows),
    };
  };

  const newSession = async () =>
    (await seedAdminSession(t.db, { secret: 'test-secret', storedPasswordValue: 'pw', signedInAt: new Date() })).row.id;
  const newVariant = async (published = false) => {
    const y = ++year;
    const seeded = await seedIssue(t.db, { year: y, numbers: [1], variants: [{ language: 'ru', published }] });
    return { variantId: seeded.variantIds.ru!, key: `${y}-01` };
  };
  const rows = async <R>(sql: string, params: unknown[] = []) => (await t.client.query<R>(sql, params)).rows;

  const draft = (n: number, over: Record<string, unknown> = {}) => ({
    ref: `a${n}`,
    title: `Publish title ${n}`,
    body: [{ kind: 'paragraph' as const, text: `First synthetic sentence ${n}. Second synthetic sentence ${n}.` }],
    tags: ['Рубрика'],
    seoTitle: `Seo title ${n}`,
    seoDescription: `Seo description ${n}.`,
    fragment: false,
    excluded: false,
    match: null as unknown,
    ...over,
  });
  const docOf = (articles: unknown[], removed: Array<{ articleId: string; title: string }> = []) => ({
    ...SEEDED_PREVIEW_DOCUMENT,
    articles,
    removed,
  });

  const snapshot = async (variantId: string) => ({
    articles: await rows(
      'SELECT id, position, title, slug, body, seo_title, seo_description FROM article WHERE variant_id = $1 ORDER BY position',
      [variantId],
    ),
    register: await rows('SELECT slug, article_id FROM article_address WHERE variant_id = $1 ORDER BY slug', [variantId]),
    links: await rows(
      `SELECT l.article_id, g.key FROM article_tag l JOIN article a ON a.id = l.article_id JOIN tag g ON g.id = l.tag_id
       WHERE a.variant_id = $1 ORDER BY l.article_id, g.key`,
      [variantId],
    ),
    passages: await rows(
      `SELECT p.article_id, p.content FROM passage p JOIN article a ON a.id = p.article_id
       WHERE a.variant_id = $1 ORDER BY p.article_id, p.content`,
      [variantId],
    ),
    tags: await rows('SELECT key FROM tag ORDER BY key'),
    publishedAt: await rows('SELECT published_at FROM issue_variant WHERE id = $1', [variantId]),
    preview: await rows('SELECT version, session_id, document FROM variant_preview WHERE variant_id = $1', [variantId]),
  });
  const previewRows = (variantId: string) =>
    rows<{ version: string }>('SELECT version FROM variant_preview WHERE variant_id = $1', [variantId]);

  // --- checkPublish (AC-13, AC-15, AC-20) ------------------------------------------------------------

  describe('checkPublish', () => {
    it('no preview of this variant is no_preview; a preview of another session is no_preview too', async () => {
      const { variantId } = await newVariant();
      const mine = await newSession();
      const other = await newSession();
      expect(await checkPublish({ variantId, sessionId: mine }, realDeps())).toEqual({ kind: 'no_preview' });

      await seedPreview(t.db, { variantId, sessionId: other, document: docOf([draft(1)]) });
      expect(await checkPublish({ variantId, sessionId: mine }, realDeps())).toEqual({ kind: 'no_preview' });
    });

    it('AC-13 / AC-20: names the untagged articles and the search-engine fields out of limit, ignoring excluded articles', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const document = docOf([
        draft(1, { tags: [] }),
        draft(2, { seoTitle: 'т'.repeat(71) }),
        draft(3, { tags: [], seoDescription: '', excluded: true }),
        draft(4),
      ]);
      await seedPreview(t.db, { variantId, sessionId, document });

      expect(await checkPublish({ variantId, sessionId }, realDeps())).toEqual({
        kind: 'blocked',
        untagged: [{ ref: 'a1', title: 'Publish title 1' }],
        seo: [{ ref: 'a2', title: 'Publish title 2', field: 'seo_title', rule: 'length' }],
      });
    });

    it('AC-14: a first publish is ready with the version and the count of non-excluded articles, replaces null', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, {
        variantId,
        sessionId,
        document: docOf([draft(1), draft(2, { excluded: true }), draft(3)]),
      });

      expect(await checkPublish({ variantId, sessionId }, realDeps())).toEqual({
        kind: 'ready',
        version,
        articles: 2,
        replaces: null,
      });
    });

    it('AC-15: over a published variant it is ready with what will be replaced, removed and redirected', async () => {
      const { variantId } = await newVariant(true);
      const { articleIds } = await seedArticles(t.db, {
        variantId,
        language: 'ru',
        articles: [{ title: 'Old one' }, { title: 'Old two' }, { title: 'Old three' }],
      });
      const sessionId = await newSession();
      const document = docOf(
        [
          draft(1, { match: { articleId: articleIds[0]!, title: 'Old one', textChanged: true, addressChanged: true } }),
          draft(2, { match: { articleId: articleIds[1]!, title: 'Old two', textChanged: false, addressChanged: false } }),
        ],
        [{ articleId: articleIds[2]!, title: 'Old three' }],
      );
      const { version } = await seedPreview(t.db, { variantId, sessionId, document });

      expect(await checkPublish({ variantId, sessionId }, realDeps())).toEqual({
        kind: 'ready',
        version,
        articles: 2,
        replaces: 3,
        removed: 1,
        addressesChanged: 1,
      });
    });
  });

  // --- publishVariant: happy path (AC-14, AC-15b) -----------------------------------------------------

  describe('publishVariant', () => {
    it('AC-14: publishes every non-excluded article with passages and published_at at once, and deletes the preview', async () => {
      const { variantId, key } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, {
        variantId,
        sessionId,
        document: docOf([draft(1, { tags: ['Рубрика', 'Вторая'] }), draft(2, { excluded: true }), draft(3)]),
      });
      const before = await rows<{ n: number }>('SELECT count(*)::int AS n FROM article WHERE variant_id = $1', [variantId]);
      expect(before[0]!.n).toBe(0);

      const result = await publishVariant({ variantId, sessionId, version }, realDeps());

      expect(result).toEqual({ ok: true, published: 2, issueKey: key });
      const published = await createArticleAdminReads(t.db).publishedArticlesOf(variantId);
      expect(published.map((a) => [a.position, a.title])).toEqual([
        [1, 'Publish title 1'],
        [2, 'Publish title 3'],
      ]);
      expect(published[0]!.tags.slice().sort()).toEqual(['Вторая', 'Рубрика']);
      expect(published[1]!.tags).toEqual(['Рубрика']);
      const passages = await rows<{ article_id: string; model: string }>(
        `SELECT p.article_id, p.model FROM passage p JOIN article a ON a.id = p.article_id WHERE a.variant_id = $1 ORDER BY a.position`,
        [variantId],
      );
      expect(passages.map((p) => p.article_id)).toEqual(published.map((a) => a.id));
      expect(passages.every((p) => p.model === 'fake-embedder')).toBe(true);
      const variant = await rows<{ published_at: Date | null }>('SELECT published_at FROM issue_variant WHERE id = $1', [variantId]);
      expect(variant[0]!.published_at).not.toBeNull();
      expect(await previewRows(variantId)).toEqual([]);

      // Readers: the page, its «more from this issue» list and the search all see the variant at once.
      const reader = createArticlePageReader(t.db);
      const page = await getArticlePage(reader, { language: 'ru', key, slug: published[0]!.slug });
      expect(page).toMatchObject({ kind: 'page', article: { title: 'Publish title 1' } });
      expect(page.kind === 'page' && page.article.more.map((m) => m.title)).toEqual(['Publish title 3']);
      const found = await searchArticles(
        { language: 'ru', question: 'A synthetic question about the first sentence', addressKey: '203.0.113.50' },
        {
          embedder,
          index: createPassageStore(t.db),
          count: createMonthlyCount(t.db),
          window: createMinuteWindow(),
          now: () => new Date('2036-03-10T10:00:00Z'),
          monthlyLimit: 1000,
          minSimilarity: -1,
          log: () => {},
        },
      );
      expect(found.kind).toBe('found');
      expect(found.kind === 'found' && found.hits.map((h) => h.articleId).sort()).toEqual(published.map((a) => a.id).sort());
    });

    it('AC-15b: two articles with the same title get their own addresses', async () => {
      const { variantId, key } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, {
        variantId,
        sessionId,
        document: docOf([draft(1, { title: 'БРОНХИТ' }), draft(2, { title: 'БРОНХИТ' })]),
      });

      expect(await publishVariant({ variantId, sessionId, version }, realDeps())).toEqual({ ok: true, published: 2, issueKey: key });

      const arts = await rows<{ id: string; slug: string }>('SELECT id, slug FROM article WHERE variant_id = $1 ORDER BY position', [variantId]);
      expect(new Set(arts.map((a) => a.slug)).size).toBe(2);
      const register = await rows<{ slug: string; article_id: string }>('SELECT slug, article_id FROM article_address WHERE variant_id = $1', [variantId]);
      expect(register.map((r) => r.slug).sort()).toEqual(arts.map((a) => a.slug).sort());
    });

    it('AC-15: a replacement keeps matched ids, redirects the old address, removes unmatched, leaves no old passage', async () => {
      const { variantId, key } = await newVariant(true);
      const { articleIds, slugs } = await seedArticles(t.db, {
        variantId,
        language: 'ru',
        articles: [{ title: 'Alpha', tags: ['Старая'] }, { title: 'Beta', tags: ['Старая'] }, { title: 'Gamma', tags: ['Старая'] }],
      });
      const [q] = await embedder.embed(['old']);
      await seedPassages(
        t.db,
        ['Old passage alpha.', 'Old passage beta.', 'Old passage gamma.'].map((content, i) => ({
          articleId: articleIds[i]!,
          language: 'ru' as const,
          content,
          embedding: q!,
        })),
      );
      const sessionId = await newSession();
      const document = docOf(
        [
          draft(1, {
            title: 'Alpha renamed',
            tags: ['Старая', 'Новая'],
            match: { articleId: articleIds[0]!, title: 'Alpha', textChanged: true, addressChanged: true },
          }),
          draft(2, { title: 'Delta' }),
          draft(3, { title: 'Beta' }),
        ],
        [
          { articleId: articleIds[1]!, title: 'Beta' },
          { articleId: articleIds[2]!, title: 'Gamma' },
        ],
      );
      const { version } = await seedPreview(t.db, { variantId, sessionId, document });
      await t.client.query(`UPDATE issue_variant SET published_at = '2020-01-01T00:00:00Z' WHERE id = $1`, [variantId]);

      const result = await publishVariant({ variantId, sessionId, version }, realDeps());

      expect(result).toEqual({ ok: true, published: 3, issueKey: key });
      const arts = await rows<{ id: string; title: string; slug: string }>(
        'SELECT id, title, slug FROM article WHERE variant_id = $1 ORDER BY position',
        [variantId],
      );
      expect(arts.map((a) => a.title)).toEqual(['Alpha renamed', 'Delta', 'Beta']);
      expect(arts[0]!.id).toBe(articleIds[0]);
      expect(articleIds.slice(1)).not.toContain(arts[2]!.id);
      expect(arts[2]!.slug).not.toBe(slugs[1]); // an address ever published is never given to another article
      const reader = createArticlePageReader(t.db);
      expect(await getArticlePage(reader, { language: 'ru', key, slug: slugs[0]! })).toEqual({ kind: 'moved', slug: arts[0]!.slug });
      expect((await getArticlePage(reader, { language: 'ru', key, slug: slugs[1]! })).kind).toBe('not_found');
      expect((await getArticlePage(reader, { language: 'ru', key, slug: slugs[2]! })).kind).toBe('not_found');
      expect((await getArticlePage(reader, { language: 'ru', key, slug: arts[0]!.slug })).kind).toBe('page');
      const old = await rows<{ n: number }>(`SELECT count(*)::int AS n FROM passage WHERE content LIKE 'Old passage%'`);
      expect(old[0]!.n).toBe(0);
      const fresh = await rows<{ n: number }>(
        `SELECT count(*)::int AS n FROM passage p JOIN article a ON a.id = p.article_id WHERE a.variant_id = $1`,
        [variantId],
      );
      expect(fresh[0]!.n).toBe(3);
      const at = await rows<{ published_at: Date }>('SELECT published_at FROM issue_variant WHERE id = $1', [variantId]);
      expect(new Date(at[0]!.published_at).toISOString()).toBe('2020-01-01T00:00:00.000Z');
    });

    it('does not touch the monthly search count', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });
      const total = () => rows<{ n: number }>('SELECT coalesce(sum(searches), 0)::int AS n FROM search_month');
      const before = await total();

      expect((await publishVariant({ variantId, sessionId, version }, realDeps())).ok).toBe(true);

      expect(await total()).toEqual(before);
    });

    it('publishes about 80 articles well inside two minutes', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const document = docOf(Array.from({ length: 80 }, (_, i) => draft(i + 1)));
      const { version } = await seedPreview(t.db, { variantId, sessionId, document });
      const started = performance.now();

      const result = await publishVariant({ variantId, sessionId, version }, realDeps());

      expect(result).toMatchObject({ ok: true, published: 80 });
      expect(performance.now() - started).toBeLessThan(120_000);
    }, 150_000);

    // --- refusals ---------------------------------------------------------------------------------------

    it('AC-13 / AC-20: untagged articles and a 71-char search-engine title are validation_error, nothing taken or written', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const document = docOf([draft(1, { tags: [] }), draft(2, { seoTitle: 'т'.repeat(71) }), draft(3)]);
      const { version } = await seedPreview(t.db, { variantId, sessionId, document });
      const before = await snapshot(variantId);
      const deps = realDeps();
      const lock = vi.fn(deps.withLockedVariant);
      const build = vi.fn(deps.buildPassages);

      const result = await publishVariant({ variantId, sessionId, version }, { ...deps, withLockedVariant: lock, buildPassages: build });

      expect(result).toEqual({
        ok: false,
        code: 'validation_error',
        untagged: [{ ref: 'a1', title: 'Publish title 1' }],
        seo: [{ ref: 'a2', title: 'Publish title 2', field: 'seo_title', rule: 'length' }],
      });
      expect(lock).not.toHaveBeenCalled();
      expect(build).not.toHaveBeenCalled();
      expect(await snapshot(variantId)).toEqual(before);
    });

    it('a stale, never-issued, missing or other-session version is conflict preview_changed and changes nothing', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const other = await newSession();
      const first = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });
      const second = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });
      const before = await snapshot(variantId);
      const conflict = { ok: false, code: 'conflict', reason: 'preview_changed' };

      expect(await publishVariant({ variantId, sessionId, version: first.version }, realDeps())).toEqual(conflict);
      expect(await publishVariant({ variantId, sessionId, version: newId() }, realDeps())).toEqual(conflict);
      expect(await publishVariant({ variantId, sessionId: other, version: second.version }, realDeps())).toEqual(conflict);
      expect(await snapshot(variantId)).toEqual(before);

      const bare = await newVariant();
      expect(await publishVariant({ variantId: bare.variantId, sessionId, version: newId() }, realDeps())).toEqual(conflict);
    });

    it('a double click: the second publish with the same version is conflict and publishes nothing more', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });

      expect((await publishVariant({ variantId, sessionId, version }, realDeps())).ok).toBe(true);
      const again = await publishVariant({ variantId, sessionId, version }, realDeps());

      expect(again).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
      const n = await rows<{ n: number }>('SELECT count(*)::int AS n FROM article WHERE variant_id = $1', [variantId]);
      expect(n[0]!.n).toBe(1);
    });

    it('a variant that no longer exists, or a malformed id, is not_found', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });
      await t.client.query('DELETE FROM issue_variant WHERE id = $1', [variantId]);

      expect(await publishVariant({ variantId, sessionId, version }, realDeps())).toEqual({ ok: false, code: 'not_found' });
      expect(await publishVariant({ variantId: 'not-a-uuid', sessionId, version: newId() }, realDeps())).toEqual({
        ok: false,
        code: 'not_found',
      });
    });

    it('a variant deleted after the preview was read and before the lock is not_found and nothing is written', async () => {
      const { variantId } = await newVariant();
      const sessionId = await newSession();
      const { version } = await seedPreview(t.db, { variantId, sessionId, document: docOf([draft(1)]) });
      const deps = realDeps();
      const writeArticles = vi.fn(deps.replaceArticleSet);
      const writePassages = vi.fn(deps.writePassages);

      const result = await publishVariant(
        { variantId, sessionId, version },
        {
          ...deps,
          replaceArticleSet: writeArticles,
          writePassages,
          withLockedVariant: async <T>(id: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) => {
            await t.client.query('DELETE FROM issue_variant WHERE id = $1', [id]);
            return deps.withLockedVariant(id, fn);
          },
        },
      );

      expect(result).toEqual({ ok: false, code: 'not_found' });
      expect(writeArticles).not.toHaveBeenCalled();
      expect(writePassages).not.toHaveBeenCalled();
    });

    // --- all-or-nothing (AC-14) --------------------------------------------------------------------------

    type Overrides = Partial<ReturnType<typeof realDeps>>;
    const injections: Array<[string, (deps: ReturnType<typeof realDeps>) => Overrides]> = [
      [
        'the provider fails while building passages',
        () => ({ buildPassages: (articles) => buildPassages(articles, failingEmbedder) }),
      ],
      [
        'the article writer throws after its writes',
        (deps) => ({
          replaceArticleSet: async (...args) => {
            await deps.replaceArticleSet(...args);
            throw new Error('boom after the article set');
          },
        }),
      ],
      [
        'the passage writer throws after its writes',
        (deps) => ({
          writePassages: async (tx, ids, passageRows) => {
            await deps.writePassages(tx, ids, passageRows);
            throw new Error('boom after the passages');
          },
        }),
      ],
      [
        'the commit fails after every write',
        (deps) => ({
          withLockedVariant: (id, fn) =>
            deps.withLockedVariant(id, async (variant, tx) => {
              await fn(variant, tx);
              throw new Error('boom at commit');
            }),
        }),
      ],
    ];

    async function scenario(kind: 'first' | 'republish') {
      const { variantId } = await newVariant(kind === 'republish');
      const sessionId = await newSession();
      const fresh = `Новая рубрика ${++tagNo}`;
      let document;
      if (kind === 'first') {
        document = docOf([draft(1, { tags: [fresh] }), draft(2, { tags: [fresh, 'Рубрика'] })]);
      } else {
        const { articleIds } = await seedArticles(t.db, {
          variantId,
          language: 'ru',
          articles: [{ title: 'Kept old', tags: ['Старая'] }, { title: 'Dropped old', tags: ['Старая'] }],
        });
        const [q] = await embedder.embed(['old']);
        await seedPassages(
          t.db,
          articleIds.map((articleId, i) => ({ articleId, language: 'ru' as const, content: `Old passage ${i}.`, embedding: q! })),
        );
        document = docOf(
          [
            draft(1, {
              title: 'Kept renamed',
              tags: [fresh],
              match: { articleId: articleIds[0]!, title: 'Kept old', textChanged: true, addressChanged: true },
            }),
            draft(2, { tags: [fresh] }),
          ],
          [{ articleId: articleIds[1]!, title: 'Dropped old' }],
        );
      }
      const { version } = await seedPreview(t.db, { variantId, sessionId, document });
      return { variantId, sessionId, version };
    }

    describe.each(['first', 'republish'] as const)('AC-14: all-or-nothing, %s publish', (kind) => {
      it.each(injections)('%s: Readers\' view and the preview stay as they were, and a retry succeeds', async (_name, inject) => {
        const { variantId, sessionId, version } = await scenario(kind);
        const before = await snapshot(variantId);
        const deps = realDeps();

        const result = await publishVariant({ variantId, sessionId, version }, { ...deps, ...inject(deps) });

        expect(result).toEqual({ ok: false, code: 'internal_error' });
        expect(await snapshot(variantId)).toEqual(before);
        expect((await previewRows(variantId)).map((r) => r.version)).toEqual([version]);

        const retry = await publishVariant({ variantId, sessionId, version }, realDeps());
        expect(retry).toMatchObject({ ok: true, published: 2 });
        expect(await previewRows(variantId)).toEqual([]);
      });
    });

    it('a provider failure takes no lock', async () => {
      const { variantId, sessionId, version } = await scenario('first');
      const deps = realDeps();
      const lock = vi.fn(deps.withLockedVariant);

      const result = await publishVariant(
        { variantId, sessionId, version },
        { ...deps, withLockedVariant: lock, buildPassages: (articles: Parameters<typeof buildPassages>[0]) => buildPassages(articles, failingEmbedder) },
      );

      expect(result).toEqual({ ok: false, code: 'internal_error' });
      expect(lock).not.toHaveBeenCalled();
    });
  });
});
