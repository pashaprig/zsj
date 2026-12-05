import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/**
 * The one Subscribe call of a page. Its destination lives here only: the configured external
 * address (passed by the page from `getEnv().SUBSCRIPTION_URL`) or the «Subscription» page.
 */
export function SubscribeCall({ subscriptionUrl }: { subscriptionUrl?: string }) {
  const t = useTranslations('Archive');
  return (
    <Button asChild size="lg">
      {subscriptionUrl ? (
        <a href={subscriptionUrl} rel="noopener noreferrer">
          {t('subscribe')}
        </a>
      ) : (
        <Link href="/subscription">{t('subscribe')}</Link>
      )}
    </Button>
  );
}
