import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/**
 * The one Subscribe call of a page. Its destination lives here only, so it can switch from the
 * «Subscription» page to the Admin's external address in one place (article-search §8).
 */
export function SubscribeCall() {
  const t = useTranslations('Archive');
  return (
    <Button asChild size="lg">
      <Link href="/subscription">{t('subscribe')}</Link>
    </Button>
  );
}
