'use server';

import { redirect } from 'next/navigation';
import {
  correctPreview as correct,
  publishVariant as publish,
  suggestTags as suggest,
  type CorrectInput,
  type CorrectResult,
} from '@/modules/ingest/server';
import { adminAction, type SessionEnded } from '../../../../_lib/guard';
import { listAddress } from '../../../_lib/list-address';

type Correction = CorrectInput['correction'];

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
};

const texts = (formData: FormData, name: string) =>
  formData.getAll(name).filter((value): value is string => typeof value === 'string');

/** The body of an `edit_text` form: parallel kind / text fields in order; an emptied block is dropped. */
function bodyOf(formData: FormData) {
  const kinds = texts(formData, 'blockKind');
  return texts(formData, 'blockText')
    .map((blockText, i) => ({ kind: kinds[i] === 'subheading' ? ('subheading' as const) : ('paragraph' as const), text: blockText }))
    .filter((block) => block.text.trim() !== '');
}

/** The correction the form posts, or null for an op this action does not know. */
function correctionOf(formData: FormData, op: string, ref: string): Correction | null {
  switch (op) {
    case 'join_previous':
      return { op, ref };
    case 'exclude':
      return { op, ref, excluded: text(formData, 'excluded') === '1' };
    case 'split':
      return { op, ref, atBlock: Number(text(formData, 'atBlock')) };
    case 'edit_title':
      return { op, ref, title: text(formData, 'title') };
    case 'edit_text':
      return { op, ref, body: bodyOf(formData) };
    case 'set_tags':
      return { op, ref, tags: texts(formData, 'tag') };
    case 'set_seo':
      return { op, ref, seoTitle: text(formData, 'seoTitle'), seoDescription: text(formData, 'seoDescription') };
    case 'set_match':
      return { op, ref, articleId: text(formData, 'articleId') || null };
    default:
      return null;
  }
}

/**
 * One correction of the preview (SCR-09 rows, SCR-10 blocks; AC-11, AC-13b, AC-15, AC-19, AC-20): the Admin session
 * first (AC-16), then the ingest use case, which applies it at once and answers with the new version. A changed
 * preview goes back to SCR-09 with `?notice=stale`; a variant deleted meanwhile goes to the list of Issues (SCR-07);
 * a split, and an exclusion made on SCR-10, leave for SCR-09 at the row; the other answers return to the form.
 */
export async function correctPreview(
  _previous: CorrectResult | undefined,
  formData: FormData,
): Promise<CorrectResult | SessionEnded> {
  return adminAction(async (session) => {
    const variantId = text(formData, 'variantId');
    const issueKey = text(formData, 'issueKey');
    const lang = text(formData, 'lang');
    const op = text(formData, 'op');
    const ref = text(formData, 'ref');
    const correction = ref === '' ? null : correctionOf(formData, op, ref);
    if (!correction) return { ok: false, code: 'not_found' } as const;

    const base = `/admin/issues/${issueKey}/${lang}/articles`;
    const result = await correct({ variantId, sessionId: session.id, version: text(formData, 'version'), correction });
    if (!result.ok && result.code === 'conflict' && result.reason === 'preview_changed') redirect(`${base}?notice=stale`);
    if (!result.ok && result.code === 'not_found') redirect(listAddress({ at: issueKey, error: 'variant_gone' }));
    const leaves = op === 'split' || (op === 'exclude' && text(formData, 'returnTo') === 'list');
    if (result.ok && leaves) redirect(`${base}#${ref}`);
    return result;
  });
}

/** Tags already used in the variant's language that match the typed text, in their first spelling (AC-13b). */
export async function suggestTags(variantId: string, typed: string): Promise<string[] | SessionEnded> {
  return adminAction(async () => suggest(variantId, typed));
}

/**
 * Publish the confirmed preview (SCR-11; AC-13–AC-16): the Admin session first, then the whole variant at once with
 * exactly the version the page carried. Every answer leaves the page: success and a variant gone to the list of
 * Issues (SCR-07), the others back to the preview (SCR-09) with a notice.
 */
export async function publishVariant(_previous: unknown, formData: FormData): Promise<SessionEnded> {
  return adminAction(async (session) => {
    const issueKey = text(formData, 'issueKey');
    const lang = text(formData, 'lang');
    const base = `/admin/issues/${issueKey}/${lang}/articles`;
    const result = await publish({ variantId: text(formData, 'variantId'), sessionId: session.id, version: text(formData, 'version') });
    if (result.ok) {
      redirect(listAddress({ done: 'published', at: issueKey, lang: lang === 'uk' ? 'uk' : 'ru', count: result.published }));
    }
    switch (result.code) {
      case 'validation_error':
        return redirect(`${base}?notice=blocked`);
      case 'conflict':
        return redirect(`${base}?notice=stale`);
      case 'internal_error':
        return redirect(`${base}?notice=failed`);
      case 'not_found':
        return redirect(listAddress({ at: issueKey, error: 'publish_gone' }));
    }
  });
}
