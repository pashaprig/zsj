import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArchiveYearView } from '@/components/archive-year-view';
import { IssuePageView } from '@/components/issue-page-view';
import { getPathname } from '@/i18n/navigation';
import { otherLanguage, parseArchiveSegment, type Language } from '@/modules/issues';
import { getIssuePage, listArchiveYear } from '@/modules/issues/server';
import { getEnv } from '@/shared/env';
import { NotFoundError } from '@/shared/errors';

/** Rendered per request, no page cache, so a new publication shows on the next request (ADR-0001). */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: string; key: string }> };

/** null instead of NotFoundError, so the page and its metadata both map a miss to «page not found». */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (err) {
    if (err instanceof NotFoundError) return null;
    throw err;
  }
}

/** The year view; null when the year has nothing Published in this language. */
const readYear = cache((lang: Language, segment: string) => orNull(listArchiveYear(lang, segment)));
/** The Issue page; null for a malformed key or a non-Published variant — identical for every miss (AC-07). */
const readIssue = cache((lang: Language, segment: string) => orNull(getIssuePage(lang, segment)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, key } = await params;
  const lang = locale as Language;
  const segment = parseArchiveSegment(key, new Date());
  if (!segment) return {};
  const origin = getEnv().SITE_URL.replace(/\/$/, '');
  if (segment.kind === 'issue') {
    const issue = await readIssue(lang, key);
    if (!issue) return {};
    const t = await getTranslations({ locale: lang, namespace: 'Metadata' });
    const title = `${t('title')} — ${issue.label}`;
    // No other-language counterpart: an Issue page never hints at the other variant (AC-08, AC-11).
    return { title, openGraph: { title, images: [origin + issue.coverUrl] } };
  }
  const view = await readYear(lang, key);
  if (!view) return {};
  const t = await getTranslations({ locale: lang, namespace: 'Archive' });
  const other = otherLanguage(lang);
  return {
    title: t('metaYearTitle', { year: view.year }),
    // The counterpart year page, only when the other language has a Published variant in this year (AC-11).
    ...(view.counterpartYear && {
      alternates: { languages: { [other]: origin + getPathname({ href: `/archive/${view.year}`, locale: other }) } },
    }),
  };
}

/** `/archive/{year}` (SCR-01) and `/archive/{issue key}` (SCR-02); anything else is «page not found». */
export default async function ArchiveSegmentPage({ params }: Props) {
  const { locale, key } = await params;
  const lang = locale as Language;
  setRequestLocale(lang);
  const segment = parseArchiveSegment(key, new Date());
  if (!segment) notFound();
  const subscriptionUrl = getEnv().SUBSCRIPTION_URL;
  if (segment.kind === 'issue') {
    const issue = await readIssue(lang, key);
    if (!issue) notFound();
    return <IssuePageView view={issue} subscriptionUrl={subscriptionUrl} />;
  }
  const view = await readYear(lang, key);
  if (!view) notFound();
  return <ArchiveYearView view={view} subscriptionUrl={subscriptionUrl} />;
}
