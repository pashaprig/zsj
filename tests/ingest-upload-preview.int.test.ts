import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strToU8, zipSync } from 'fflate';
import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
/* eslint-disable no-restricted-imports -- the test composes the ingest use cases with real infra itself */
import { getPreview, getPreviewArticle } from '@/modules/ingest/application/get-preview';
import { uploadVariantFile } from '@/modules/ingest/application/upload-variant-file';
import { readDocx } from '@/modules/ingest/infra/docx-reader';
import { createPreviewStore } from '@/modules/ingest/infra/preview-store';
import { createArticleAdminReads } from '@/modules/issues/infra/article-admin-reads';
import { createIssueListReader } from '@/modules/issues/infra/issue-list-reader';
/* eslint-enable no-restricted-imports */
import { article, issueVariant, variantPreview } from '@/shared/db/schema';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { seedAdminSession } from './helpers/auth-session';
import { createTestDb } from './helpers/db';
import { seedArticles } from './helpers/seed-articles';
import { seedPreview } from './helpers/seed-preview';
import { seedIssue } from './helpers/seed-issues';

// T13 — upload a Word file into this session's preview and read the preview views (AC-10, AC-12, AC-15, AC-17).
//
// Expected production shapes (all new):
//   uploadVariantFile(input: { variantId; sessionId; bytes: Uint8Array }, deps: UploadDeps)
//     -> Promise<{ variantId: string; version: string; articleCount: number; replaces: number | null }>
//   getPreview(variantId, sessionId, deps)               -> Promise<PreviewView | null>
//   getPreviewArticle(variantId, sessionId, ref, deps)   -> Promise<PreviewArticleView | null>
//   deps = { previews: PreviewStore; variants: { variantById }; published: { publishedArticlesOf }; readDocx }
//   createPreviewStore(db) in infra/preview-store.ts.
//   Refusals: ValidationError with details { file: { reason, format? } }; unknown variant: NotFoundError.

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const STYLES = `<?xml version="1.0" encoding="UTF-8"?><w:styles ${W}>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>
    <w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
</w:styles>`;
const para = (text: string, style: 'Normal' | 'Heading1') =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
const docxOf = (documentXml: string): Uint8Array =>
  zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(documentXml),
    'word/styles.xml': strToU8(STYLES),
  });
const documentOf = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`;
const h = (t: string) => para(t, 'Heading1');
const p = (t: string) => para(t, 'Normal');

// Three articles; titles are Heading1 paragraphs, bodies Normal.
const T1 = 'Заголовок первый';
const T2 = 'Заголовок второй';
const T3 = 'Заголовок третий';
const B1a = 'Первый текст статьи один.';
const B1b = 'Первый текст статьи два.';
const B2 = 'Второй текст.';
const B3 = 'Третий текст.';
const THREE_ARTICLES = docxOf(documentOf(h(T1) + p(B1a) + p(B1b) + h(T2) + p(B2) + h(T3) + p(B3)));
const OTHER_FILE = docxOf(documentOf(h('Другой заголовок') + p('Другой текст.')));
const NO_TITLES = docxOf(documentOf(p('просто текст без заголовков.') + p('ещё один абзац обычного текста.')));
const BROKEN_XML = docxOf('<w:document');
const LEGACY_DOC = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
const NOT_DOCX = strToU8('plain text, not a Word file');

const SAMPLE = fileURLToPath(new URL('../newspappers/11.2026/11 rus 2026.docx', import.meta.url));

describe('upload a Word file into this session\'s preview and read it (T13)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let deps: {
    previews: ReturnType<typeof createPreviewStore>;
    variants: ReturnType<typeof createIssueListReader>;
    published: ReturnType<typeof createArticleAdminReads>;
    readDocx: typeof readDocx;
  };
  let year = 3000;

  beforeAll(async () => {
    t = await createTestDb();
    deps = {
      previews: createPreviewStore(t.db),
      variants: createIssueListReader(t.db),
      published: createArticleAdminReads(t.db),
      readDocx,
    };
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
  const previewRows = (variantId: string) =>
    t.db.select().from(variantPreview).where(eq(variantPreview.variantId, variantId));
  const totalPreviews = async () => Number((await t.db.select({ n: count() }).from(variantPreview))[0]!.n);
  const refusalOf = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (err) {
      return err;
    }
    throw new Error('expected the upload to be refused, but it resolved');
  };

  // --- AC-10 -------------------------------------------------------------------------------------

  it('AC-10: stores one preview of the variant tied to the session and returns its summary', async () => {
    const issue = await seedIssue(t.db, { year: 2026, numbers: [11], variants: [{ language: 'ru' }] });
    const variantId = issue.variantIds.ru!;
    const sessionId = await newSession();

    const result = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

    expect(result).toEqual({ variantId, version: expect.any(String), articleCount: 3, replaces: null });
    const rows = await previewRows(variantId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ variantId, sessionId, version: result.version });
    expect(rows[0]!.document).toMatchObject({ language: 'ru' });

    const view = await getPreview(variantId, sessionId, deps);
    expect(view).toEqual({
      variantId,
      version: result.version,
      issue: { key: '2026-11', label: '№11, 2026' },
      language: 'ru',
      replaces: null,
      articles: [
        expect.objectContaining({ ref: 'a1', title: T1, length: B1a.length + B1b.length, tags: [], fragment: false, excluded: false, match: null, problems: ['no_tag'] }),
        expect.objectContaining({ ref: 'a2', title: T2, beginning: B2, length: B2.length, match: null }),
        expect.objectContaining({ ref: 'a3', title: T3, beginning: B3, length: B3.length, match: null }),
      ],
      removed: [],
    });
    expect(view!.articles[0]!.beginning.startsWith(B1a)).toBe(true);
  });

  it('AC-10: nothing is published by an upload — the variant and its articles are untouched', async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();
    await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

    expect(await deps.published.publishedArticlesOf(variantId)).toEqual([]);
    const [variant] = await t.db.select().from(issueVariant).where(eq(issueVariant.id, variantId));
    expect(variant!.publishedAt).toBeNull();
  });

  it('AC-10: a second upload in the same session replaces the row and takes a new version', async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();
    const first = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

    const second = await uploadVariantFile({ variantId, sessionId, bytes: OTHER_FILE }, deps);

    expect(second.version).not.toBe(first.version);
    expect(second.articleCount).toBe(1);
    expect(await previewRows(variantId)).toHaveLength(1);
    const view = await getPreview(variantId, sessionId, deps);
    expect(view!.version).toBe(second.version);
    expect(view!.articles.map((a) => a.title)).toEqual(['Другой заголовок']);
  });

  it("a preview of another (ended) session is absent for this one, and this session's upload replaces it", async () => {
    const variantId = await newVariant();
    const earlier = await newSession();
    const current = await newSession();
    const seeded = await seedPreview(t.db, { variantId, sessionId: earlier });

    expect(await getPreview(variantId, current, deps)).toBeNull();
    expect(await getPreviewArticle(variantId, current, 'a1', deps)).toBeNull();
    expect((await getPreview(variantId, earlier, deps))!.version).toBe(seeded.version);

    const result = await uploadVariantFile({ variantId, sessionId: current, bytes: THREE_ARTICLES }, deps);

    const rows = await previewRows(variantId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ sessionId: current, version: result.version });
    expect(await getPreview(variantId, earlier, deps)).toBeNull();
    expect((await getPreview(variantId, current, deps))!.articles).toHaveLength(3);
  });

  it('the preview of another variant is not read for this variant', async () => {
    const mine = await newVariant();
    const other = await newVariant();
    const sessionId = await newSession();
    await uploadVariantFile({ variantId: other, sessionId, bytes: THREE_ARTICLES }, deps);

    expect(await getPreview(mine, sessionId, deps)).toBeNull();
  });

  it('a preview row dies with its session (ADR-0002: no extra code needed)', async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();
    await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);
    await t.client.query('DELETE FROM admin_session WHERE id = $1', [sessionId]);

    expect(await previewRows(variantId)).toEqual([]);
    expect(await getPreview(variantId, sessionId, deps)).toBeNull();
  });

  // --- getPreviewArticle -------------------------------------------------------------------------

  it('getPreviewArticle: reads one article of this session\'s preview (first upload: matchOptions null)', async () => {
    const issue = await seedIssue(t.db, { year: ++year, numbers: [1], variants: [{ language: 'ru' }] });
    const variantId = issue.variantIds.ru!;
    const sessionId = await newSession();
    const { version } = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

    const view = await getPreviewArticle(variantId, sessionId, 'a1', deps);

    expect(view).toEqual({
      variantId,
      version,
      issue: { key: `${year}-01`, label: `№1, ${year}` },
      language: 'ru',
      ref: 'a1',
      title: T1,
      body: [
        { kind: 'paragraph', text: B1a },
        { kind: 'paragraph', text: B1b },
      ],
      excluded: false,
      tags: [],
      seoTitle: `${T1} — ЗОЖ`,
      seoDescription: `${B1a} ${B1b}`,
      match: null,
      matchOptions: null,
    });
  });

  it('getPreviewArticle: an unknown ref is null', async () => {
    const variantId = await newVariant();
    const sessionId = await newSession();
    await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

    expect(await getPreviewArticle(variantId, sessionId, 'a99', deps)).toBeNull();
  });

  // --- AC-12 -------------------------------------------------------------------------------------

  describe('AC-12: a refused file changes nothing and names its reason', () => {
    const cases: Array<[string, Uint8Array, { reason: string; format?: string }]> = [
      ['an older .doc', LEGACY_DOC, { reason: 'legacy_format', format: 'doc' }],
      ['not a Word file', NOT_DOCX, { reason: 'not_docx' }],
      ['a .docx that cannot be read', BROKEN_XML, { reason: 'unreadable' }],
      ['a readable file with no article titles', NO_TITLES, { reason: 'no_titles' }],
    ];

    it.each(cases)('%s: ValidationError with the reason; the existing preview and published articles stay', async (_name, bytes, file) => {
      const variantId = await newVariant({ published: true });
      await seedArticles(t.db, { variantId, language: 'ru', articles: [{ title: 'Опубликованная' }] });
      const sessionId = await newSession();
      const before = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);
      const publishedBefore = await deps.published.publishedArticlesOf(variantId);

      const err = await refusalOf(uploadVariantFile({ variantId, sessionId, bytes }, deps));

      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).details).toEqual({ file });
      const rows = await previewRows(variantId);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.version).toBe(before.version);
      expect((await getPreview(variantId, sessionId, deps))!.articles).toHaveLength(3);
      expect(await deps.published.publishedArticlesOf(variantId)).toEqual(publishedBefore);
    });

    it('a refused first upload stores no preview at all', async () => {
      const variantId = await newVariant();
      const sessionId = await newSession();
      await refusalOf(uploadVariantFile({ variantId, sessionId, bytes: NO_TITLES }, deps));
      expect(await previewRows(variantId)).toEqual([]);
    });
    // "larger than 10 MB" is refused by the route from the declared body length before any read (T16); the use
    // case has no size rule, so no test here.
  });

  // --- AC-17 -------------------------------------------------------------------------------------

  describe('AC-17: the variant must exist first', () => {
    it.each([['an id nothing has', () => newId()], ['a malformed id', () => 'not-a-uuid']])(
      '%s: NotFoundError and nothing stored',
      async (_name, make) => {
        const sessionId = await newSession();
        const before = await totalPreviews();

        const err = await refusalOf(uploadVariantFile({ variantId: make(), sessionId, bytes: THREE_ARTICLES }, deps));

        expect(err).toBeInstanceOf(NotFoundError);
        expect(await totalPreviews()).toBe(before);
      },
    );

    it('a missing variant is reported before the file is looked at', async () => {
      const sessionId = await newSession();
      const err = await refusalOf(uploadVariantFile({ variantId: newId(), sessionId, bytes: NOT_DOCX }, deps));
      expect(err).toBeInstanceOf(NotFoundError);
    });
  });

  // --- AC-15 -------------------------------------------------------------------------------------

  describe('AC-15: a re-upload of a published variant is matched to the published articles', () => {
    const oldBody = [
      { kind: 'paragraph' as const, text: B1a },
      { kind: 'paragraph' as const, text: B1b },
    ];

    async function publishedVariant() {
      const variantId = await newVariant({ published: true });
      const { articleIds } = await seedArticles(t.db, {
        variantId,
        language: 'ru',
        articles: [
          { title: T1, body: oldBody, tags: ['Грипп'] }, // same title and same text as the new a1
          { title: 'Старая статья' }, // position 2: matched to a2 by place; title and text differ
          { title: 'Удаляемая статья' }, // position 3: matched to a3 by place
          { title: 'Лишняя статья' }, // position 4: nobody holds it -> removed
        ],
      });
      return { variantId, articleIds };
    }

    it('counts what publishing replaces, matches by title then place, and lists the removed ones', async () => {
      const { variantId, articleIds } = await publishedVariant();
      const sessionId = await newSession();
      const publishedBefore = await deps.published.publishedArticlesOf(variantId);

      const result = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

      expect(result).toMatchObject({ articleCount: 3, replaces: 4 });
      const view = (await getPreview(variantId, sessionId, deps))!;
      expect(view.replaces).toBe(4);
      expect(view.articles[0]).toMatchObject({
        ref: 'a1',
        tags: ['Грипп'], // kept from the earlier article
        match: { articleId: articleIds[0], title: T1, textChanged: false, addressChanged: false },
      });
      expect(view.articles[1]).toMatchObject({
        ref: 'a2',
        match: { articleId: articleIds[1], title: 'Старая статья', textChanged: true, addressChanged: true },
      });
      expect(view.articles[2]!.match).toMatchObject({ articleId: articleIds[2], title: 'Удаляемая статья' });
      expect(view.removed).toEqual([{ articleId: articleIds[3], title: 'Лишняя статья' }]);
      // the published set is untouched until the Admin confirms at publishing
      expect(await deps.published.publishedArticlesOf(variantId)).toEqual(publishedBefore);
      const [row] = await t.db.select({ n: count() }).from(article).where(eq(article.variantId, variantId));
      expect(Number(row!.n)).toBe(4);
    });

    it('getPreviewArticle lists the published articles as match options with who holds each', async () => {
      const { variantId, articleIds } = await publishedVariant();
      const sessionId = await newSession();
      await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);

      const view = (await getPreviewArticle(variantId, sessionId, 'a2', deps))!;

      expect(view.match).toMatchObject({ articleId: articleIds[1] });
      expect(view.matchOptions).toEqual([
        { articleId: articleIds[0], title: T1, position: 1, heldByRef: 'a1' },
        { articleId: articleIds[1], title: 'Старая статья', position: 2, heldByRef: 'a2' },
        { articleId: articleIds[2], title: 'Удаляемая статья', position: 3, heldByRef: 'a3' },
        { articleId: articleIds[3], title: 'Лишняя статья', position: 4, heldByRef: null },
      ]);
    });

    it('an unpublished variant has replaces null and no match options', async () => {
      const variantId = await newVariant({ published: false });
      const sessionId = await newSession();
      const result = await uploadVariantFile({ variantId, sessionId, bytes: THREE_ARTICLES }, deps);
      expect(result.replaces).toBeNull();
      expect((await getPreview(variantId, sessionId, deps))!.removed).toEqual([]);
    });
  });

  // --- timing --------------------------------------------------------------------------------------

  it.skipIf(!existsSync(SAMPLE))('the sample Russian variant of Issue №11 becomes a stored preview within 30 s', async () => {
    const variantId = await newVariant({ language: 'ru' });
    const sessionId = await newSession();
    const bytes = readFileSync(SAMPLE);

    const started = performance.now();
    const result = await uploadVariantFile({ variantId, sessionId, bytes }, deps);
    const seconds = (performance.now() - started) / 1000;

    expect(result.articleCount).toBeGreaterThan(1);
    expect(await previewRows(variantId)).toHaveLength(1);
    expect(seconds).toBeLessThanOrEqual(30);
  }, 60_000);
});
