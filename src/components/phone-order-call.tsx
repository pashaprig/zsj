import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

/**
 * The «order the whole issue by phone» offer. The number comes from the caller (read through
 * `getEnv()` in the page); nothing is rendered when it is not configured.
 */
export function PhoneOrderCall({ phone }: { phone?: string }) {
  const t = useTranslations('PhoneOrder');
  if (!phone) return null;
  return (
    <p className="flex flex-wrap items-center gap-2">
      <span>{t('offer')}</span>
      <Button variant="outline" asChild>
        <a href={`tel:${phone}`}>{phone}</a>
      </Button>
    </p>
  );
}
