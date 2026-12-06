import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArticleLinkList } from '@/components/article-link-list';
import { PhoneOrderCall } from '@/components/phone-order-call';
import { SubscribeCall } from '@/components/subscribe-call';
import { getArticlePage } from '@/modules/issues/server';
import { getEnv } from '@/shared/env';

/** Rendered per request, no page cache (screens SCR-02). */
export const dynamic = 'force-dynamic';

type Locale = 'uk' | 'ru';
type Props = { params: Promise<{ locale: string; key: string; slug: string }> };

/** Intrinsic size of a Cover thumbnail, as in ArticleCard. */
const THUMB_WIDTH = 283;
const THUMB_HEIGHT = 400;
const MORE_VISIBLE = 10;
const SIMILAR_MAX = 5;

const read = cache((language: Locale, key: string, slug: string) => getArticlePage({ language, key, slug }));
const addressOf = (locale: Locale, key: string, slug: string) => `${locale === 'ru' ? '/ru' : ''}/archive/${key}/${slug}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, key, slug } = await params;
  const locale = rawLocale as Locale;
  const result = await read(locale, key, slug);
  if (result.kind !== 'page') return {};
  const { article } = result;
  return {
    // The relative og:image and canonical below resolve against the public site address, not the request host.
    metadataBase: new URL(getEnv().SITE_URL),
    title: article.seoTitle,
    description: article.seoDescription,
    openGraph: {
      title: article.seoTitle,
      description: article.seoDescription,
      images: [`/covers/${locale}/${key}/full`],
    },
    alternates: { canonical: addressOf(locale, key, slug) },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { locale: rawLocale, key, slug } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const result = await read(locale, key, slug);
  if (result.kind === 'moved') permanentRedirect(addressOf(locale, key, result.slug));
  if (result.kind !== 'page') notFound();

  const { article } = result;
  const t = await getTranslations({ locale, namespace: 'Article' });
  const env = getEnv();

  return (
    <article className="space-y-8">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          {/* Plain <img>: Covers are already sized copies, no Next.js image optimizer (sad.md §8 Images). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/covers/${locale}/${key}/thumb`}
            alt=""
            width={THUMB_WIDTH}
            height={THUMB_HEIGHT}
            className="h-auto w-20 shrink-0 rounded-md border border-border bg-muted"
          />
          <p className="text-sm font-medium text-muted-foreground">{article.issue.label}</p>
        </div>
        <h1 className="text-2xl font-bold">{article.title}</h1>
      </header>
      <div className="space-y-4">
        {article.body.map((block, i) =>
          block.kind === 'subheading' ? (
            <h2 key={i} className="pt-2 text-xl font-semibold">
              {block.text}
            </h2>
          ) : (
            <p key={i}>{block.text}</p>
          ),
        )}
      </div>
      <div className="space-y-4">
        <div>
          <SubscribeCall subscriptionUrl={env.SUBSCRIPTION_URL} />
        </div>
        <PhoneOrderCall phone={env.ORDER_PHONE} />
      </div>
      <ArticleLinkList heading={t('more')} items={article.more} language={locale} visible={MORE_VISIBLE} />
      <ArticleLinkList heading={t('similar')} items={article.similar.slice(0, SIMILAR_MAX)} language={locale} showIssue />
    </article>
  );
}
