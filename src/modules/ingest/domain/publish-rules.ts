import type { SeoFieldError } from './corrections';
import type { PreviewArticle, PreviewDocument } from './preview-document';
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from './seo-prefill';

export type PreviewProblem = 'no_tag' | 'seo_title' | 'seo_description';
export type PreviewRef = { ref: string; title: string };

const inLimit = (value: string, max: number) => value.length >= 1 && value.length <= max;

/** Search-engine field errors of one article, title field first (AC-20). */
export function seoErrorsOf(article: PreviewArticle): SeoFieldError[] {
  const base = { ref: article.ref, title: article.title, rule: 'length' } as const;
  const errors: SeoFieldError[] = [];
  if (!inLimit(article.seoTitle, SEO_TITLE_MAX)) errors.push({ ...base, field: 'seo_title' });
  if (!inLimit(article.seoDescription, SEO_DESCRIPTION_MAX)) errors.push({ ...base, field: 'seo_description' });
  return errors;
}

/** What still blocks publishing this article (AC-13, AC-20). */
export function problemsOf(article: PreviewArticle): PreviewProblem[] {
  const problems: PreviewProblem[] = [];
  if (article.tags.length === 0) problems.push('no_tag');
  for (const error of seoErrorsOf(article)) problems.push(error.field);
  return problems;
}

/** The articles that block publishing; excluded articles are not part of what is published. */
export function checkPublish(doc: PreviewDocument): { untagged: PreviewRef[]; seo: SeoFieldError[] } {
  const included = doc.articles.filter((a) => !a.excluded);
  return {
    untagged: included.filter((a) => a.tags.length === 0).map((a) => ({ ref: a.ref, title: a.title })),
    seo: included.flatMap(seoErrorsOf),
  };
}
