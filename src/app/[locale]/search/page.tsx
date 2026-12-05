import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArticleCard } from '@/components/article-card';
import { SubscribeCall } from '@/components/subscribe-call';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { addressKey } from '@/modules/auth';
import { cardsFor } from '@/modules/issues/server';
import { searchArticles } from '@/modules/search/server';
import { getEnv } from '@/shared/env';

/** Every search is rendered per request; the question never reaches a cache (sad.md §8). */
export const dynamic = 'force-dynamic';

type Locale = 'uk' | 'ru';
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

/** The shared Input primitive carries invalid-state styles unconditionally; the field styles itself per state instead. */
const FIELD =
  'flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm';

const firstOf = (q: string | string[] | undefined) => (Array.isArray(q) ? q[0] : q);

/** The title is constant and never repeats the question (spec §6.1 search-spam); the page is not listed. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Search' });
  return { title: t('metaTitle'), robots: { index: false } };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'Search' });
  const question = firstOf((await searchParams).q);

  const outcome =
    question === undefined
      ? undefined
      : await searchArticles({
          language: locale,
          question,
          addressKey: addressKey((await headers()).get('x-real-ip') ?? undefined),
        });

  const subscribe = <SubscribeCall subscriptionUrl={getEnv().SUBSCRIPTION_URL} />;
  const archive = (
    <Button asChild variant="outline">
      <Link href="/archive">{t('toArchive')}</Link>
    </Button>
  );

  let results: React.ReactNode = null;
  if (outcome?.kind === 'found') {
    const byId = new Map((await cardsFor(outcome.hits.map((h) => h.articleId))).map((c) => [c.articleId, c]));
    const items = outcome.hits.flatMap((h) => {
      const card = byId.get(h.articleId);
      return card ? [{ card, excerpt: h.excerpt }] : [];
    });
    results = (
      <>
        {outcome.fallback && <Alert>{t('fallback')}</Alert>}
        <ol className="space-y-3">
          {items.map(({ card, excerpt }, i) => (
            <li key={card.articleId}>
              <ArticleCard
                title={card.title}
                excerpt={excerpt}
                label={card.issue.label}
                href={`/archive/${card.issue.key}/${card.slug}`}
                language={card.language}
                thumbUrl={`/covers/${card.language}/${card.issue.key}/thumb`}
                eager={i < 3}
              />
            </li>
          ))}
        </ol>
        <div>{subscribe}</div>
      </>
    );
  } else if (outcome?.kind === 'nothing') {
    results = (
      <>
        <p>{t('nothing')}</p>
        <div className="flex flex-wrap gap-2">
          {archive}
          {subscribe}
        </div>
      </>
    );
  } else if (outcome?.kind === 'too_many') {
    results = <Alert>{t('tooMany')}</Alert>;
  } else if (outcome?.kind === 'unavailable') {
    results = (
      <div className="space-y-3">
        <Alert>{t('unavailable')}</Alert>
        {archive}
      </div>
    );
  }

  const invalid = outcome?.kind === 'invalid_question';
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <form role="search" method="get" action="" className="space-y-2">
        <Label htmlFor="q">{t('label')}</Label>
        <div className="flex gap-2">
          <input
            id="q"
            name="q"
            type="search"
            autoFocus
            defaultValue={question ?? ''}
            {...(invalid ? { 'aria-invalid': true } : {})}
            className={`${FIELD} ${invalid ? 'border-destructive' : 'border-border'}`}
            aria-describedby={invalid ? 'q-error' : 'q-hint'}
          />
          <Button type="submit">{t('submit')}</Button>
        </div>
        {invalid ? (
          <p id="q-error" className="text-sm text-destructive">
            {t('invalid')}
          </p>
        ) : (
          <p id="q-hint" className="text-sm text-muted-foreground">
            {t('hint')}
          </p>
        )}
      </form>
      {results}
    </section>
  );
}
