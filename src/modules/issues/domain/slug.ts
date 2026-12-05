/**
 * Article slugs (ADR-0006 «Slug»): the title transliterated by the variant's language, lower case, words joined by
 * hyphens, cut at a whole word to at most 60 characters. Pure.
 */
import type { Language } from './language';

export const SLUG_MAX = 60;
const FALLBACK = 'article';

// Ukrainian: national table, Cabinet of Ministers resolution No. 55 (2010).
const UK: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh',
  ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ю: 'iu', я: 'ia',
};
// Word-initial forms that differ from the in-word ones.
const UK_INITIAL: Record<string, string> = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' };

// Russian: one fixed table (simplified GOST 7.79 «B»-like; х -> h so «Бронхит» -> bronhit).
const RU: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

const SILENT = new Set(['ь', 'ъ', '’', "'", 'ʼ']);

function transliterate(title: string, language: Language): string {
  const chars = [...title.toLowerCase()];
  let out = '';
  let wordStart = true;
  chars.forEach((ch, i) => {
    let piece: string | undefined;
    if (language === 'uk') {
      if (SILENT.has(ch)) piece = '';
      else if (ch === 'г' && chars[i - 1] === 'з') piece = 'gh'; // «зг» -> «zgh»
      else piece = (wordStart ? UK_INITIAL[ch] : undefined) ?? UK[ch];
    } else {
      piece = RU[ch];
    }
    if (piece === undefined) piece = /[a-z0-9]/.test(ch) ? ch : ' ';
    out += piece;
    if (piece !== '') wordStart = piece === ' ';
  });
  return out;
}

function cut(slug: string, max: number): string {
  if (slug.length <= max) return slug;
  if (slug[max] === '-') return slug.slice(0, max);
  const head = slug.slice(0, max);
  const lastHyphen = head.lastIndexOf('-');
  return lastHyphen > 0 ? head.slice(0, lastHyphen) : head;
}

export function slugify(title: string, language: Language): string {
  const joined = transliterate(title, language)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cut(joined, SLUG_MAX) || FALLBACK;
}

/** The base if free, else `base-2`, `base-3`, … — the first free one; the result stays within 60 characters. */
export function withFreeSuffix(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, SLUG_MAX - suffix.length).replace(/-+$/, '')}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
