import { useTranslations } from 'next-intl';
import { IssueTile } from '@/components/issue-tile';
import { SubscribeCall } from '@/components/subscribe-call';
import { YearSwitcher } from '@/components/year-switcher';

/** The widest grid row (4 tiles at ≥ 768 px): these tiles load eagerly, the rest lazily (spec §6 page weight). */
const FIRST_ROW = 4;

type YearView = { year: number; years: number[]; tiles: { key: string; label: string; thumbUrl: string }[] };

type Props = {
  /** null → the empty archive (AC-04): no year, no switcher, no tiles. */
  view: YearView | null;
  subscriptionUrl?: string;
};

/** SCR-01: the archive year page — heading, year switcher, the year's tiles newest first, one Subscribe call. */
export function ArchiveYearView({ view, subscriptionUrl }: Props) {
  const t = useTranslations('Archive');
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold">{view ? `${t('title')} · ${view.year}` : t('title')}</h1>
      {view ? (
        <>
          <YearSwitcher years={view.years} current={view.year} />
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {view.tiles.map((tile, i) => (
              <li key={tile.key}>
                <IssueTile href={`/archive/${tile.key}`} label={tile.label} thumbUrl={tile.thumbUrl} eager={i < FIRST_ROW} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground">{t('empty')}</p>
      )}
      <div>
        <SubscribeCall subscriptionUrl={subscriptionUrl} />
      </div>
    </section>
  );
}
