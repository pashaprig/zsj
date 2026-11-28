import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type Props = {
  /** Years with a Published variant in this language, newest first. */
  years: number[];
  current: number;
};

/** Plain server-rendered year links: work without JavaScript and keep every year crawlable. */
export function YearSwitcher({ years, current }: Props) {
  const t = useTranslations('Archive');
  return (
    <nav aria-label={t('years')} className="flex flex-wrap gap-1 text-sm">
      {years.map((year) => (
        <Link
          key={year}
          href={`/archive/${year}`}
          aria-current={year === current ? 'page' : undefined}
          className={cn(
            'rounded-md px-2 py-1',
            year === current ? 'bg-secondary font-semibold' : 'text-muted-foreground hover:bg-muted',
          )}
        >
          {year}
        </Link>
      ))}
    </nav>
  );
}
