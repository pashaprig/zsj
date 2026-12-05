import { tagKey, type Block } from '@/modules/issues';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { reconcileMatches, setMatch, type PublishedArticle } from './matching';
import type { PreviewArticle, PreviewDocument } from './preview-document';
import { seoErrorsOf } from './publish-rules';
import { prefillSeoDescription, prefillSeoTitle } from './seo-prefill';

export type Correction =
  | { op: 'join_previous'; ref: string }
  | { op: 'split'; ref: string; atBlock: number }
  | { op: 'exclude'; ref: string; excluded: boolean }
  | { op: 'edit_title'; ref: string; title: string }
  | { op: 'edit_text'; ref: string; body: Block[] }
  | { op: 'set_tags'; ref: string; tags: string[] }
  | { op: 'set_seo'; ref: string; seoTitle: string; seoDescription: string }
  | { op: 'set_match'; ref: string; articleId: string | null };

export type SeoFieldError = { ref: string; title: string; field: 'seo_title' | 'seo_description'; rule: 'length' };
export type CorrectionError =
  | SeoFieldError
  | { ref: string; title: string; field: 'tags'; rule: 'issue_number'; tag: string };

export type CorrectionContext = {
  /** Tag names already used on articles of this language; their first saved spelling wins. */
  existingTagNames: readonly string[];
  /** The variant's published articles; given for every correction, it keeps the re-upload's match marks and removal list true. */
  published?: readonly PublishedArticle[];
};

export type CorrectionResult = {
  doc: PreviewDocument;
  errors: CorrectionError[];
  /** `set_match` refused: another new article already holds that earlier article; `doc` is unchanged. */
  conflict?: { reason: 'match_taken'; heldBy: { ref: string; title: string } };
};

/** «№11», «11», «№7–8»: the issue number is never a tag. */
const ISSUE_NUMBER = /^(№\s*)?\d+(\s*[-–—]\s*\d+)?$/;

function nextRef(doc: PreviewDocument): string {
  const numbers = doc.articles.map((a) => /^a(\d+)$/.exec(a.ref)).map((m) => (m ? Number(m[1]) : 0));
  return `a${Math.max(0, ...numbers) + 1}`;
}

function normalizeTags(
  article: PreviewArticle,
  tags: string[],
  existing: readonly string[],
): { tags: string[]; errors: CorrectionError[] } {
  const known = new Map<string, string>();
  for (const name of existing) if (!known.has(tagKey(name))) known.set(tagKey(name), name);
  const kept = new Map<string, string>();
  const errors: CorrectionError[] = [];
  for (const tag of tags) {
    const key = tagKey(tag);
    if (key === '') continue;
    if (ISSUE_NUMBER.test(key)) {
      errors.push({ ref: article.ref, title: article.title, field: 'tags', rule: 'issue_number', tag });
    } else if (!kept.has(key)) {
      kept.set(key, known.get(key) ?? tag.trim().replace(/\s+/g, ' '));
    }
  }
  return { tags: [...kept.values()], errors };
}

/** Applies one Admin correction without touching `doc`; seo and issue-number problems are reported, the rest is saved. */
export function applyCorrection(doc: PreviewDocument, correction: Correction, context: CorrectionContext): CorrectionResult {
  const result = correct(doc, correction, context);
  if (result.conflict || !context.published) return result;
  return { ...result, doc: reconcileMatches(result.doc, context.published) };
}

function correct(doc: PreviewDocument, correction: Correction, context: CorrectionContext): CorrectionResult {
  const index = doc.articles.findIndex((a) => a.ref === correction.ref);
  const article = doc.articles[index];
  if (!article) throw new NotFoundError(`No article ${correction.ref} in the preview`);

  const replace = (...next: PreviewArticle[]): PreviewDocument => ({
    ...doc,
    articles: [...doc.articles.slice(0, index), ...next, ...doc.articles.slice(index + 1)],
  });
  const update = (changes: Partial<PreviewArticle>) => replace({ ...article, ...changes });

  switch (correction.op) {
    case 'join_previous': {
      const previous = doc.articles[index - 1];
      if (!previous) throw new ValidationError('The first article has no previous article to join');
      const joined = { ...previous, body: [...previous.body, { kind: 'subheading', text: article.title } as const, ...article.body] };
      return {
        doc: { ...doc, articles: [...doc.articles.slice(0, index - 1), joined, ...doc.articles.slice(index + 1)] },
        errors: [],
      };
    }
    case 'split': {
      const at = correction.atBlock;
      if (!Number.isInteger(at) || at < 1 || at > article.body.length - 2) {
        throw new ValidationError('Cannot split at this block');
      }
      const title = article.body[at]!.text;
      const body = article.body.slice(at + 1);
      const created: PreviewArticle = {
        ref: nextRef(doc),
        title,
        body,
        tags: [],
        seoTitle: prefillSeoTitle(title, doc.language),
        seoDescription: prefillSeoDescription(body),
        fragment: false,
        excluded: false,
        match: null,
      };
      return { doc: replace({ ...article, body: article.body.slice(0, at) }, created), errors: [] };
    }
    case 'exclude':
      return { doc: update({ excluded: correction.excluded }), errors: [] };
    case 'edit_title':
      return { doc: update({ title: correction.title }), errors: [] };
    case 'edit_text': {
      const body = correction.body.filter((b) => b.text.trim() !== '');
      if (body.length === 0) throw new ValidationError('An article needs at least one block of text');
      return { doc: update({ body }), errors: [] };
    }
    case 'set_tags': {
      const { tags, errors } = normalizeTags(article, correction.tags, context.existingTagNames);
      return { doc: update({ tags }), errors };
    }
    case 'set_seo': {
      const saved = { ...article, seoTitle: correction.seoTitle, seoDescription: correction.seoDescription };
      return { doc: replace(saved), errors: seoErrorsOf(saved) };
    }
    case 'set_match': {
      const result = setMatch(doc, correction.ref, correction.articleId, context.published ?? []);
      if ('conflict' in result) return { doc, errors: [], conflict: { reason: result.conflict, heldBy: result.heldBy } };
      return { doc: result, errors: [] };
    }
  }
}
