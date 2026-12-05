import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
/* eslint-disable no-restricted-imports -- the test composes the ingest use cases with real infra itself */
import { checkPublish } from '@/modules/ingest/application/check-publish';
import { getPreview, getPreviewArticle } from '@/modules/ingest/application/get-preview';
import { correctPreview } from '@/modules/ingest/application/correct-preview';
import { suggestTags } from '@/modules/ingest/application/suggest-tags';
import { createPreviewStore } from '@/modules/ingest/infra/preview-store';
import { createArticleAdminReads } from '@/modules/issues/infra/article-admin-reads';
import { createIssueListReader } from '@/modules/issues/infra/issue-list-reader';
/* eslint-enable no-restricted-imports */
import { tag, variantPreview } from '@/shared/db/schema';
import { NotFoundError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { seedAdminSession } from './helpers/auth-session';
import { createTestDb } from './helpers/db';
import { seedArticles } from './helpers/seed-articles';
import { SEEDED_PREVIEW_DOCUMENT, seedPreview } from './helpers/seed-preview';
import { seedIssue } from './helpers/seed-issues';

// T14 — apply one correction to this session's preview and suggest tags (AC-11, AC-13b, AC-15, AC-19, AC-20).
//
// Expected production shapes (all new, application layer; the session id is an argument, never read from cookies):
//   correctPreview(input: { variantId: string; sessionId: string; version: string; correction: Correction }, deps: CorrectDeps)
//     -> Promise<CorrectResult>
//   suggestTags(input: { variantId: string; text: string }, deps: SuggestDeps) -> Promise<string[]>
//   CorrectDeps = { previews: PreviewStore; variants: VariantLookup; published: PublishedArticles;
//                   tags: { existingTagNames(language, keys): Promise<Map<string, string>> } }
//   SuggestDeps = { variants: VariantLookup; tags: { tagSuggestions(language, text): Promise<string[]> } }
//   type CorrectResult =
//     | { ok: true; version: string }
//     | { ok: false; code: 'validation_error'; version: string | null; errors: CorrectionError[] }
//     | { ok: false; code: 'conflict'; reason: 'preview_changed' }
//     | { ok: false; code: 'conflict'; reason: 'match_taken'; heldBy: { ref: string; title: string } }
//     | { ok: false; code: 'not_found' };
//   Correction / CorrectionError are the domain types of domain/corrections.ts.
//   suggestTags for an unknown variant: NotFoundError (the language comes from the variant).

describe('correct this session\'s preview and suggest tags (T14)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let deps: {
    previews: ReturnType<typeof createPreviewStore>;
    variants: ReturnType<typeof createIssueListReader>;
    published: ReturnType<typeof createArticleAdminReads>;
    tags: ReturnType<typeof createArticleAdminReads>;
  };
  let year = 3500;

  beforeAll(async () => {
    t = await createTestDb();
    const reads = createArticleAdminReads(t.db);
    deps = { previews: createPreviewStore(t.db), variants: createIssueListReader(t.db), published: reads, tags: reads };
  });
  afterAll(async () => {
    await t.close();
  });

  const newSession = async () =>
    (await seedAdminSession(t.db, { secret: 'test-secret', storedPasswordValue: 'pw', signedInAt: new Date() })).row.id;
  const newVariant = async (opts: { language?: 'uk' | 'ru'; published?: boolean } = {}) =>
    (
      await seedIssue(t.db, {
        year: ++year,
        numbers: [1],
        variants: [{ language: opts.language ?? 'ru', published: opts.published }],
      })
    ).variantIds[opts.language ?? 'ru']!;
  const rowOf = async (variantId: string) =>
    (await t.db.select().from(variantPreview).where(eq(variantPreview.variantId, variantId)))[0];
  const refusalOf = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (err) {
      return err;
    }
    throw new Error('expected a refusal, but it resolved');
  };
  const setup = async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();
    const { version } = await seedPreview(t.db, { variantId, sessionId });
    return { variantId, sessionId, version };
  };

  // --- AC-11 ---------------------------------------------------------------------------------------

  it('AC-11: a correction with the current version is applied, stored and takes a new version', async () => {
    const { variantId, sessionId, version } = await setup();

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'edit_title', ref: 'a1', title: 'Edited title' } },
      deps,
    );

    expect(result).toEqual({ ok: true, version: expect.any(String) });
    const newVersion = (result as { version: string }).version;
    expect(newVersion).not.toBe(version);
    expect((await rowOf(variantId))!.version).toBe(newVersion);
    const view = (await getPreview(variantId, sessionId, deps))!;
    expect(view.version).toBe(newVersion);
    expect(view.articles.map((a) => a.title)).toEqual(['Edited title', 'Seeded title two']);
  });

  it('AC-11: excluding a fragment and the next correction on the new version both apply', async () => {
    const { variantId, sessionId, version } = await setup();

    const first = (await correctPreview(
      { variantId, sessionId, version, correction: { op: 'exclude', ref: 'a2', excluded: true } },
      deps,
    )) as { ok: true; version: string };
    const second = await correctPreview(
      { variantId, sessionId, version: first.version, correction: { op: 'edit_title', ref: 'a1', title: 'Second edit' } },
      deps,
    );

    expect(second).toEqual({ ok: true, version: expect.any(String) });
    const view = (await getPreview(variantId, sessionId, deps))!;
    expect(view.articles.map((a) => [a.ref, a.title, a.excluded])).toEqual([
      ['a1', 'Second edit', false],
      ['a2', 'Seeded title two', true],
    ]);
  });

  // --- stale or missing preview (flow 6) ---------------------------------------------------------------

  it('a stale version (another tab already corrected) is conflict preview_changed and nothing is written', async () => {
    const { variantId, sessionId, version } = await setup();
    await correctPreview({ variantId, sessionId, version, correction: { op: 'edit_title', ref: 'a1', title: 'Tab one' } }, deps);
    const before = await rowOf(variantId);

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'edit_title', ref: 'a1', title: 'Tab two' } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect(await rowOf(variantId)).toEqual(before);
    expect((await getPreview(variantId, sessionId, deps))!.articles[0]!.title).toBe('Tab one');
  });

  it('a version that was never issued is conflict preview_changed', async () => {
    const { variantId, sessionId } = await setup();
    const before = await rowOf(variantId);

    const result = await correctPreview(
      { variantId, sessionId, version: newId(), correction: { op: 'exclude', ref: 'a1', excluded: true } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect(await rowOf(variantId)).toEqual(before);
  });

  it('no preview of this variant at all is conflict preview_changed', async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();

    const result = await correctPreview(
      { variantId, sessionId, version: newId(), correction: { op: 'exclude', ref: 'a1', excluded: true } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect(await rowOf(variantId)).toBeUndefined();
  });

  it('a preview of another session is not corrected: conflict preview_changed, row untouched', async () => {
    const variantId = await newVariant();
    const earlier = await newSession();
    const current = await newSession();
    const { version } = await seedPreview(t.db, { variantId, sessionId: earlier });
    const before = await rowOf(variantId);

    const result = await correctPreview(
      { variantId, sessionId: current, version, correction: { op: 'edit_title', ref: 'a1', title: 'Not mine' } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect(await rowOf(variantId)).toEqual(before);
  });

  it('a preview replaced by a new upload makes the old page version stale', async () => {
    const { variantId, sessionId, version } = await setup();
    const fresh = await seedPreview(t.db, { variantId, sessionId });

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'exclude', ref: 'a1', excluded: true } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect((await rowOf(variantId))!.version).toBe(fresh.version);
  });

  // --- deleted variant -------------------------------------------------------------------------------

  it('a variant deleted after the page opened is not_found', async () => {
    const { variantId, sessionId, version } = await setup();
    await t.client.query('DELETE FROM issue_variant WHERE id = $1', [variantId]);

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'edit_title', ref: 'a1', title: 'Late' } },
      deps,
    );

    expect(result).toEqual({ ok: false, code: 'not_found' });
  });

  it('a malformed variant id is not_found', async () => {
    const sessionId = await newSession();
    const result = await correctPreview(
      { variantId: 'not-a-uuid', sessionId, version: newId(), correction: { op: 'exclude', ref: 'a1', excluded: true } },
      deps,
    );
    expect(result).toEqual({ ok: false, code: 'not_found' });
  });

  // --- AC-19 / AC-20: field errors keep the rest saved -----------------------------------------------------

  it('AC-20: a 71-char search-engine title is reported and the valid description is saved with a new version', async () => {
    const { variantId, sessionId, version } = await setup();
    const longTitle = 'т'.repeat(71);

    const result = await correctPreview(
      {
        variantId,
        sessionId,
        version,
        correction: { op: 'set_seo', ref: 'a1', seoTitle: longTitle, seoDescription: 'A fine description.' },
      },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      code: 'validation_error',
      version: expect.any(String),
      errors: [{ ref: 'a1', title: 'Seeded title one', field: 'seo_title', rule: 'length' }],
    });
    const saved = (result as { version: string }).version;
    expect(saved).not.toBe(version);
    expect((await rowOf(variantId))!.version).toBe(saved);
    const view = (await getPreviewArticle(variantId, sessionId, 'a1', deps))!;
    expect(view.seoDescription).toBe('A fine description.');
    expect(view.version).toBe(saved);
  });

  it('AC-20: an empty description is reported against its own field only', async () => {
    const { variantId, sessionId, version } = await setup();

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'set_seo', ref: 'a2', seoTitle: 'Short title', seoDescription: '' } },
      deps,
    );

    expect(result).toMatchObject({
      ok: false,
      code: 'validation_error',
      errors: [{ ref: 'a2', title: 'Seeded title two', field: 'seo_description', rule: 'length' }],
    });
    expect((await getPreviewArticle(variantId, sessionId, 'a2', deps))!.seoTitle).toBe('Short title');
  });

  it('AC-19: valid search-engine fields are saved as ok', async () => {
    const { variantId, sessionId, version } = await setup();

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'set_seo', ref: 'a1', seoTitle: 'Own title', seoDescription: 'Own description.' } },
      deps,
    );

    expect(result).toEqual({ ok: true, version: expect.any(String) });
    const view = (await getPreviewArticle(variantId, sessionId, 'a1', deps))!;
    expect([view.seoTitle, view.seoDescription]).toEqual(['Own title', 'Own description.']);
  });

  // --- AC-13b: tags -------------------------------------------------------------------------------------

  it('AC-13b: «№11» is refused as a tag, «Кашель» is saved and the version advances', async () => {
    const { variantId, sessionId, version } = await setup();

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'set_tags', ref: 'a1', tags: ['№11', 'Кашель'] } },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      code: 'validation_error',
      version: expect.any(String),
      errors: [{ ref: 'a1', title: 'Seeded title one', field: 'tags', rule: 'issue_number', tag: '№11' }],
    });
    expect((result as { version: string }).version).not.toBe(version);
    expect((await getPreviewArticle(variantId, sessionId, 'a1', deps))!.tags).toEqual(['Кашель']);
  });

  it('AC-13b: a tag typed in another case or with spaces takes the spelling first saved for that language', async () => {
    const published = await newVariant({ published: true });
    await seedArticles(t.db, { variantId: published, language: 'ru', articles: [{ title: 'Earlier', tags: ['Печень'] }] });
    const { variantId, sessionId, version } = await setup();

    const result = await correctPreview(
      { variantId, sessionId, version, correction: { op: 'set_tags', ref: 'a1', tags: ['  ПЕЧЕНЬ ', 'Новый тег'] } },
      deps,
    );

    expect(result).toEqual({ ok: true, version: expect.any(String) });
    expect((await getPreviewArticle(variantId, sessionId, 'a1', deps))!.tags).toEqual(['Печень', 'Новый тег']);
  });

  // --- AC-15: set_match -----------------------------------------------------------------------------------

  describe('AC-15: set_match', () => {
    async function republishedSetup(opts: { tagged?: boolean } = {}) {
      const published = await newVariant({ published: true });
      const { articleIds } = await seedArticles(t.db, {
        variantId: published,
        language: 'ru',
        articles: [{ title: 'Seeded title one' }, { title: 'Earlier two' }, { title: 'Earlier three' }],
      });
      const sessionId = await newSession();
      const tags = opts.tagged ? ['Кашель'] : [];
      const [a1, a2] = SEEDED_PREVIEW_DOCUMENT.articles.map((a) => ({ ...a, tags }));
      const document = {
        ...SEEDED_PREVIEW_DOCUMENT,
        articles: [
          { ...a1!, match: { articleId: articleIds[0]!, title: 'Seeded title one', textChanged: false, addressChanged: false } },
          a2!,
        ],
        removed: [
          { articleId: articleIds[1]!, title: 'Earlier two' },
          { articleId: articleIds[2]!, title: 'Earlier three' },
        ],
      };
      const { version } = await seedPreview(t.db, { variantId: published, sessionId, document });
      return { variantId: published, sessionId, version, articleIds };
    }

    it('refuses an earlier article another new article holds: conflict match_taken with heldBy, nothing written', async () => {
      const { variantId, sessionId, version, articleIds } = await republishedSetup();
      const before = await rowOf(variantId);

      const result = await correctPreview(
        { variantId, sessionId, version, correction: { op: 'set_match', ref: 'a2', articleId: articleIds[0]! } },
        deps,
      );

      expect(result).toEqual({
        ok: false,
        code: 'conflict',
        reason: 'match_taken',
        heldBy: { ref: 'a1', title: 'Seeded title one' },
      });
      expect(await rowOf(variantId)).toEqual(before);
    });

    it('points a new article at a free earlier article: saved, new version, the removed list follows', async () => {
      const { variantId, sessionId, version, articleIds } = await republishedSetup();

      const result = await correctPreview(
        { variantId, sessionId, version, correction: { op: 'set_match', ref: 'a2', articleId: articleIds[1]! } },
        deps,
      );

      expect(result).toEqual({ ok: true, version: expect.any(String) });
      const view = (await getPreview(variantId, sessionId, deps))!;
      expect(view.articles[1]!.match).toMatchObject({ articleId: articleIds[1], title: 'Earlier two' });
      expect(view.removed).toEqual([{ articleId: articleIds[2], title: 'Earlier three' }]);
    });

    it('clearing a match (null) is saved', async () => {
      const { variantId, sessionId, version } = await republishedSetup();

      const result = await correctPreview(
        { variantId, sessionId, version, correction: { op: 'set_match', ref: 'a1', articleId: null } },
        deps,
      );

      expect(result).toEqual({ ok: true, version: expect.any(String) });
      expect((await getPreview(variantId, sessionId, deps))!.articles[0]!.match).toBeNull();
    });

    it('excluding a matched article puts its earlier article on the removed list and the publish check counts it (review F1)', async () => {
      const { variantId, sessionId, version, articleIds } = await republishedSetup({ tagged: true });
      const before = await checkPublish({ variantId, sessionId }, deps);
      expect(before).toMatchObject({ kind: 'ready', replaces: 3, removed: 2 });

      const result = await correctPreview(
        { variantId, sessionId, version, correction: { op: 'exclude', ref: 'a1', excluded: true } },
        deps,
      );

      expect(result).toEqual({ ok: true, version: expect.any(String) });
      const view = (await getPreview(variantId, sessionId, deps))!;
      expect(view.articles[0]!.match).toBeNull();
      expect(view.removed.map((r) => r.articleId)).toEqual(articleIds);
      expect(await checkPublish({ variantId, sessionId }, deps)).toMatchObject({ kind: 'ready', replaces: 3, removed: 3 });
    });
  });

  // --- suggestTags (AC-13b) -----------------------------------------------------------------------------------

  describe('suggestTags', () => {
    it('lists used tags of the variant language only, in their first spelling, for typed text matched by key', async () => {
      const ru = await newVariant({ published: true });
      await seedArticles(t.db, {
        variantId: ru,
        language: 'ru',
        articles: [{ title: 'S1', tags: ['Кашель', 'Кашлюк'] }, { title: 'S2', tags: ['КАШЕЛЬ', 'Сердце'] }],
      });
      // a tag no article uses must not be suggested
      await t.db.insert(tag).values({ id: newId(), language: 'ru', key: 'кашемир', name: 'Кашемир' });
      // the same prefix on a Ukrainian-variant article must not be suggested for a Russian variant
      const uk = await newVariant({ language: 'uk', published: true });
      await seedArticles(t.db, { variantId: uk, language: 'uk', articles: [{ title: 'U1', tags: ['Кашка'] }] });
      const target = await newVariant({ language: 'ru' });

      const got = await suggestTags({ variantId: target, text: ' КАШ ' }, deps);

      expect([...got].sort()).toEqual(['Кашель', 'Кашлюк']);
    });

    it('the same text on a Ukrainian variant suggests the Ukrainian tags only', async () => {
      const uk = await newVariant({ language: 'uk', published: true });
      await seedArticles(t.db, { variantId: uk, language: 'uk', articles: [{ title: 'U1', tags: ['Ліки'] }] });
      const ru = await newVariant({ language: 'ru', published: true });
      await seedArticles(t.db, { variantId: ru, language: 'ru', articles: [{ title: 'R1', tags: ['Лікар'] }] });

      expect(await suggestTags({ variantId: uk, text: 'лі' }, deps)).toEqual(['Ліки']);
    });

    it('empty or blank text suggests nothing', async () => {
      const ru = await newVariant({ language: 'ru' });
      expect(await suggestTags({ variantId: ru, text: '' }, deps)).toEqual([]);
      expect(await suggestTags({ variantId: ru, text: '   ' }, deps)).toEqual([]);
    });

    it('an unknown variant is NotFoundError', async () => {
      const err = await refusalOf(suggestTags({ variantId: newId(), text: 'каш' }, deps));
      expect(err).toBeInstanceOf(NotFoundError);
    });
  });
});
