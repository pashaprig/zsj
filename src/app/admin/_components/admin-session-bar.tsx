import { Button } from '@/components/ui/button';
import { ADMIN_STRINGS } from '../_lib/strings';
import { signOutAction } from '../sign-in/actions';

/**
 * «ЗСЖ · Адмінка … Ви увійшли [Вийти]» — display only; the guard lives in each page (ADR-0002).
 * «Вийти» is a plain form, so it works without JavaScript. At narrow widths «Ви увійшли» is
 * visually hidden but kept for screen readers.
 */
export function AdminSessionBar() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
        <span className="text-sm font-medium text-muted-foreground">{ADMIN_STRINGS.brand}</span>
        <form action={signOutAction} className="flex items-center gap-3">
          <span className="sr-only text-sm text-muted-foreground sm:not-sr-only">
            {ADMIN_STRINGS.session.signedIn}
          </span>
          <Button type="submit" variant="outline" size="sm">
            {ADMIN_STRINGS.session.signOut}
          </Button>
        </form>
      </div>
    </header>
  );
}
