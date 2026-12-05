import type { Block, Language } from '@/modules/issues';

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;

const PAPER_NAME: Record<Language, string> = { ru: 'ЗОЖ', uk: 'ЗСЖ' };

/** Cut at a whole word so the result is at most `max` characters; a single over-long word is cut hard. */
function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const space = head.lastIndexOf(' ');
  return space <= 0 ? text.slice(0, max) : head.slice(0, space).trimEnd();
}

/** «<title> — ЗОЖ|ЗСЖ»; when over 70, the paper's name goes first, then the title is cut at a whole word. */
export function prefillSeoTitle(title: string, language: Language): string {
  const clean = title.trim().replace(/\s+/g, ' ');
  const full = `${clean} — ${PAPER_NAME[language]}`;
  return full.length <= SEO_TITLE_MAX ? full : cutAtWord(clean, SEO_TITLE_MAX);
}

/** The first whole sentences of the paragraph text that fit in 160 characters; a longer first sentence is cut at a word. */
export function prefillSeoDescription(body: readonly Block[]): string {
  const text = body
    .filter((b) => b.kind === 'paragraph')
    .map((b) => b.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = text.match(/[^.!?…]+[.!?…]+["»”')]*|[^.!?…]+$/g)?.map((s) => s.trim()) ?? [];
  let result = '';
  for (const sentence of sentences) {
    const next = result ? `${result} ${sentence}` : sentence;
    if (next.length > SEO_DESCRIPTION_MAX) break;
    result = next;
  }
  return result || cutAtWord(text, SEO_DESCRIPTION_MAX);
}
