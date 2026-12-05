import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export type ArticleLink = { title: string; slug: string; issue: { key: string; label: string } };

type Props = {
  heading: string;
  items: ArticleLink[];
  language: 'uk' | 'ru';
  /** How many items stay visible; the rest go into a native <details>. */
  visible?: number;
  /** Show the muted «№9, 2026» after each title. */
  showIssue?: boolean;
};

/** A heading plus a list of article links, the first `visible` shown and the rest folded; nothing when empty. */
export function ArticleLinkList({ heading, items, language, visible = items.length, showIssue = false }: Props) {
  const t = useTranslations('Article');
  if (items.length === 0) return null;
  const head = items.slice(0, visible);
  const rest = items.slice(visible);

  const list = (links: ArticleLink[]) => (
    <ul className="space-y-2">
      {links.map((a) => (
        <li key={`${a.issue.key}/${a.slug}`}>
          <Link href={`/archive/${a.issue.key}/${a.slug}`} locale={language === 'ru' ? 'ru' : undefined} className="font-medium hover:underline">
            {a.title}
          </Link>
          {showIssue && <span className="ml-2 text-sm text-muted-foreground">{a.issue.label}</span>}
        </li>
      ))}
    </ul>
  );

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{heading}</h2>
      {list(head)}
      {rest.length > 0 && (
        <details className="group space-y-2">
          <summary className="cursor-pointer text-sm font-medium underline">
            <span className="group-open:hidden">{t('showAll', { count: items.length })}</span>
            <span className="hidden group-open:inline">{t('collapse')}</span>
          </summary>
          {list(rest)}
        </details>
      )}
    </section>
  );
}
