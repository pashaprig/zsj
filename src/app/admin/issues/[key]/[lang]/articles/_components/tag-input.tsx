'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { tagKey, type Language } from '@/modules/issues';
import type { CorrectResult } from '@/modules/ingest/server';
import { signInAddressFor } from '../../../../../_components/admin-form';
import { SESSION_ENDED } from '../../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { correctPreview, suggestTags } from '../actions';

const S = ADMIN_STRINGS.articles.article;

const PAUSE_MS = 300;

/** What Enter or a tap adds: a suggestion in its first spelling when the text matches one, else the text as typed. */
export function addTag(current: readonly string[], typed: string, suggestions: readonly string[]): string[] {
  const text = typed.trim();
  if (text === '') return [...current];
  const key = tagKey(text);
  if (current.some((tag) => tagKey(tag) === key)) return [...current];
  const known = suggestions.find((tag) => tagKey(tag) === key);
  return [...current, known ?? text];
}

export function removeTag(current: readonly string[], tag: string): string[] {
  return current.filter((one) => one !== tag);
}

/** The tag refused because it is the issue number («№11», AC-13b), or null. */
export function issueNumberRefusal(result: CorrectResult): string | null {
  if (result.ok || result.code !== 'validation_error') return null;
  for (const error of result.errors) if (error.field === 'tags') return error.tag;
  return null;
}

type Props = {
  variantId: string;
  version: string;
  issueKey: string;
  lang: Language;
  articleRef: string;
  tags: string[];
};

/** The tags of one article (SCR-10): chips with remove, suggestions while typing, every change saved at once through `set_tags`. */
export function TagInput({ variantId, version, issueKey, lang, articleRef, tags }: Props) {
  const router = useRouter();
  const [, startSaving] = useTransition();
  const [shown, setShown] = useState({ from: `${version}\u0000${tags.join('\u0001')}`, version, tags });
  const [typed, setTyped] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [refusal, setRefusal] = useState<string | null>(null);

  // The page hands over a new version or new tags after a save elsewhere: follow it (derived state, no effect).
  const from = `${version}\u0000${tags.join('\u0001')}`;
  if (shown.from !== from) setShown({ from, version, tags });

  useEffect(() => {
    const text = typed.trim();
    if (text === '') return;
    let current = true;
    const timer = setTimeout(() => {
      void suggestTags(variantId, text).then((found) => {
        if (current) setSuggestions(found === SESSION_ENDED ? [] : found);
      });
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed, variantId]);

  function save(next: string[]) {
    const formData = new FormData();
    const fields = { variantId, version: shown.version, issueKey, lang, ref: articleRef, op: 'set_tags' };
    for (const [name, value] of Object.entries(fields)) formData.append(name, value);
    for (const tag of next) formData.append('tag', tag);
    setRefusal(null);
    startSaving(async () => {
      const result = await correctPreview(undefined, formData);
      if (result === SESSION_ENDED) {
        router.push(signInAddressFor(`/admin/issues/${issueKey}/${lang}/articles/${articleRef}`));
        return;
      }
      const refused = issueNumberRefusal(result);
      setRefusal(refused);
      // A refused tag was dropped, the rest is saved under a new version.
      const saved = refused === null ? next : next.filter((tag) => tagKey(tag) !== tagKey(refused));
      const savedVersion = result.ok || result.code === 'validation_error' ? result.version : null;
      setShown((was) => ({ ...was, version: savedVersion ?? was.version, tags: saved }));
      if (savedVersion !== null) router.refresh();
    });
  }

  function add(text: string) {
    const next = addTag(shown.tags, text, suggestions);
    setTyped('');
    setSuggestions([]);
    if (next.length !== shown.tags.length) {
      setShown((was) => ({ ...was, tags: next }));
      save(next);
    }
  }

  function remove(tag: string) {
    const next = removeTag(shown.tags, tag);
    setShown((was) => ({ ...was, tags: next }));
    save(next);
  }

  const offered = typed.trim() === '' ? [] : suggestions.filter((tag) => !shown.tags.some((one) => tagKey(one) === tagKey(tag)));

  return (
    <div className="flex flex-col gap-2">
      {shown.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {shown.tags.map((tag) => (
            <li key={tag}>
              <Badge variant="secondary" className="gap-1 pr-1">
                {tag}
                <button
                  type="button"
                  aria-label={S.removeTag(tag)}
                  className="rounded-sm px-1.5 py-0.5 hover:bg-background/60"
                  onClick={() => remove(tag)}
                >
                  ×
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Input
        type="text"
        value={typed}
        placeholder={S.tagPlaceholder}
        aria-label={S.tags}
        aria-invalid={refusal !== null ? true : undefined}
        autoComplete="off"
        onChange={(event) => {
          setTyped(event.target.value);
          setRefusal(null);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          add(typed);
        }}
      />
      {offered.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {offered.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                className="rounded-md border border-border px-2 py-1 text-sm hover:bg-muted"
                onClick={() => add(tag)}
              >
                {tag}
              </button>
            </li>
          ))}
        </ul>
      )}
      {refusal !== null && <p className="text-sm text-destructive">{S.issueNumberTag(refusal)}</p>}
    </div>
  );
}
