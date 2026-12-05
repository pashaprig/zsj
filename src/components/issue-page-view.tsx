import { useTranslations } from 'next-intl';
import { SubscribeCall } from '@/components/subscribe-call';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

/** Intrinsic size of a full Cover (≤ 1200 px on the longer side), set so the page reserves its box. */
const FULL_WIDTH = 850;
const FULL_HEIGHT = 1200;

type IssueLink = { key: string; label: string };

type Props = {
  view: {
    label: string;
    coverUrl: string;
    articleCount: number;
    articles: { title: string; href: string }[];
    previous: IssueLink | null;
    next: IssueLink | null;
    archiveYear: number;
  };
  subscriptionUrl?: string;
};

/** SCR-02: one Issue — back to its year, full Cover, every article title in paper order, previous / next. */
export function IssuePageView({ view, subscriptionUrl }: Props) {
  const t = useTranslations('Issue');
  return (
    <article className="grid gap-6 md:grid-cols-3">
      {/* Plain <img>: Covers are already sized copies, no Next.js image optimizer (sad.md §8 Images). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={view.coverUrl}
        alt={view.label}
        width={FULL_WIDTH}
        height={FULL_HEIGHT}
        loading="eager"
        className="order-2 h-auto w-full rounded-md border border-border bg-muted md:order-1"
      />
      <div className="order-1 space-y-4 md:order-2 md:col-span-2">
        <Button asChild variant="link" className="h-auto px-0">
          <Link href={`/archive/${view.archiveYear}`}>{t('back', { year: view.archiveYear })}</Link>
        </Button>
        <h1 className="text-2xl font-bold">{view.label}</h1>
      </div>
      <div className="order-3 space-y-6 md:col-span-2 md:col-start-2">
        <p className="text-sm text-muted-foreground">{t('articles', { count: view.articleCount })}</p>
        <ol className="list-decimal space-y-2 pl-6">
          {view.articles.map((a) => (
            <li key={a.href}>
              <Link href={a.href} className="hover:underline">
                {a.title}
              </Link>
            </li>
          ))}
        </ol>
        <nav className="flex flex-wrap justify-between gap-2">
          {view.previous && (
            <Button asChild variant="outline">
              <Link href={`/archive/${view.previous.key}`}>{t('previous', { label: view.previous.label })}</Link>
            </Button>
          )}
          {view.next && (
            <Button asChild variant="outline" className="ml-auto">
              <Link href={`/archive/${view.next.key}`}>{t('next', { label: view.next.label })}</Link>
            </Button>
          )}
        </nav>
        <div>
          <SubscribeCall subscriptionUrl={subscriptionUrl} />
        </div>
      </div>
    </article>
  );
}
