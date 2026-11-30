import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/**
 * «Page not found» (SCR-03) for every wrong public address, in the site's language.
 * Step 4 offers the archive link; article-search owns this page and adds the search link (step 5).
 * Nothing from the address is echoed here.
 */
export default function NotFound() {
  const t = useTranslations('NotFound');
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="text-muted-foreground">{t('body')}</p>
      <Button asChild>
        <Link href="/archive">{t('toArchive')}</Link>
      </Button>
    </section>
  );
}
