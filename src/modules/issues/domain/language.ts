import { formatIssueKey, type IssueKey } from './issue-key';

/** Content language of a Language variant — data, separate from the UI locale. */
export type Language = 'uk' | 'ru';

export const LANGUAGES: readonly Language[] = ['uk', 'ru'];

export function isLanguage(value: string): value is Language {
  return (LANGUAGES as readonly string[]).includes(value);
}

export function otherLanguage(language: Language): Language {
  return language === 'uk' ? 'ru' : 'uk';
}

export type CoverSize = 'full' | 'thumb';

export function parseCoverSize(value: string): CoverSize | null {
  return value === 'full' || value === 'thumb' ? value : null;
}

/** Public Cover address: `/covers/<lang>/<key>/<size>` — readable key, never an internal id. */
export function coverPath(language: Language, key: IssueKey, size: CoverSize): string {
  return `/covers/${language}/${formatIssueKey(key)}/${size}`;
}
