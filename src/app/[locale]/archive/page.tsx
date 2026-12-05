import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArchiveYearView } from '@/components/archive-year-view';
import { redirect } from '@/i18n/navigation';
import type { Language } from '@/modules/issues';
import { listArchiveYear, resolveArchiveYear } from '@/modules/issues/server';
import { getEnv } from '@/shared/env';

/** Rendered per request, no page cache, so a new publication shows on the next request (ADR-0001). */
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ year?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Archive' });
  return { title: `${t('title')} — ЗСЖ` };
}

/**
 * The archive root (SCR-01): the newest year with a Published variant of this language, or the empty archive.
 * A year hint from the language switch (`?year=`) redirects to that year's page, or to the newest year (AC-09).
 */
export default async function ArchiveRoot({ params, searchParams }: Props) {
  const { locale } = await params;
  const lang = locale as Language;
  setRequestLocale(lang);
  const raw = (await searchParams).year;
  const hint = Array.isArray(raw) ? raw[0] : raw;

  const resolved = await resolveArchiveYear(lang, hint);
  if (resolved.kind === 'year' && hint !== undefined) redirect({ href: `/archive/${resolved.year}`, locale: lang });
  const view = resolved.kind === 'year' ? await listArchiveYear(lang, String(resolved.year)) : null;
  return <ArchiveYearView view={view} subscriptionUrl={getEnv().SUBSCRIPTION_URL} />;
}
