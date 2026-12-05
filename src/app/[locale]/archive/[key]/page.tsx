import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArchiveYearView } from '@/components/archive-year-view';
import { getPathname } from '@/i18n/navigation';
import { otherLanguage, parseArchiveSegment, type Language } from '@/modules/issues';
import { listArchiveYear } from '@/modules/issues/server';
import { getEnv } from '@/shared/env';
import { NotFoundError } from '@/shared/errors';

/** Rendered per request, no page cache, so a new publication shows on the next request (ADR-0001). */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: string; key: string }> };

/** The year view, or null when the year has nothing Published in this language (→ «page not found»). */
const readYear = cache(async (lang: Language, segment: string) => {
  try {
    return await listArchiveYear(lang, segment);
  } catch (err) {
    if (err instanceof NotFoundError) return null;
    throw err;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, key } = await params;
  const lang = locale as Language;
  const segment = parseArchiveSegment(key, new Date());
  if (segment?.kind !== 'year') return {};
  const view = await readYear(lang, key);
  if (!view) return {};
  const t = await getTranslations({ locale: lang, namespace: 'Archive' });
  const other = otherLanguage(lang);
  const origin = getEnv().SITE_URL.replace(/\/$/, '');
  return {
    title: `${t('title')} · ${view.year} — ЗСЖ`,
    // The counterpart year page, only when the other language has a Published variant in this year (AC-11).
    ...(view.counterpartYear && {
      alternates: { languages: { [other]: origin + getPathname({ href: `/archive/${view.year}`, locale: other }) } },
    }),
  };
}

/** `/archive/{year}` (SCR-01) and, from T11, `/archive/{issue key}` (SCR-02); anything else is «page not found». */
export default async function ArchiveSegmentPage({ params }: Props) {
  const { locale, key } = await params;
  const lang = locale as Language;
  setRequestLocale(lang);
  const segment = parseArchiveSegment(key, new Date());
  if (segment?.kind !== 'year') notFound();
  const view = await readYear(lang, key);
  if (!view) notFound();
  return <ArchiveYearView view={view} subscriptionUrl={getEnv().SUBSCRIPTION_URL} />;
}
