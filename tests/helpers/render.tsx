import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import uk from '../../messages/uk.json';
import ru from '../../messages/ru.json';

const MESSAGES = { uk, ru } as const;

/** Renders a component to static HTML inside the next-intl provider with the real message files. */
export function renderWithIntl(locale: 'uk' | 'ru', element: ReactElement): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      {element}
    </NextIntlClientProvider>,
  );
}
