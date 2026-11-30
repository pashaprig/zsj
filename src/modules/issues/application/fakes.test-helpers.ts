import { compareIssues, formatIssueKey, parseIssueKey, type IssueKey } from '../domain/issue-key';
import type { CoverSize, Language } from '../domain/language';
import type { IssuePageReader } from './issue-page';
import type { CoverFiles } from './public-cover';

type FakeVariant = { lang: Language; key: string; published: boolean; titles?: string[] };

const same = (a: IssueKey, b: IssueKey) => a.year === b.year && a.low === b.low && a.high === b.high;

/** In-memory IssuePageReader: only Published variants are visible, like the real read rule. */
export function fakeIssuePageReader(variants: FakeVariant[]): IssuePageReader {
  const published = (lang: Language) =>
    variants
      .filter((v) => v.lang === lang && v.published)
      .map((v) => ({ ...v, k: parseIssueKey(v.key) as IssueKey }));
  return {
    async findPublishedVariant(lang, key) {
      const v = published(lang).find((p) => same(p.k, key));
      return v ? { variantId: `${lang}:${v.key}` } : null;
    },
    async articlesOf(variantId) {
      const v = variants.find((p) => `${p.lang}:${p.key}` === variantId);
      // returned out of paper order on purpose: the use case must sort by position
      return (v?.titles ?? []).map((title, i) => ({ position: i + 1, title, slug: `article-${i + 1}` })).reverse();
    },
    async neighbours(lang, key) {
      const sorted = published(lang)
        .map((p) => p.k)
        .sort(compareIssues); // newest first
      const i = sorted.findIndex((k) => same(k, key));
      return { previous: sorted[i + 1] ?? null, next: sorted[i - 1] ?? null };
    },
  };
}

/** In-memory CoverFiles keyed by `<lang>/<key>/<size>`; counts reads. */
export function fakeCoverFiles(files: Record<string, { version: string; bytes: Uint8Array }>) {
  const id = (lang: Language, key: IssueKey, size: CoverSize) => `${lang}/${formatIssueKey(key)}/${size}`;
  const counter = { reads: 0 };
  const coverFiles: CoverFiles = {
    async version(lang, key, size) {
      return files[id(lang, key, size)]?.version ?? null;
    },
    async read(lang, key, size) {
      counter.reads++;
      return files[id(lang, key, size)]?.bytes ?? null;
    },
  };
  return { coverFiles, counter };
}
