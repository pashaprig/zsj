import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/** Locale routing for public pages (ADR-0006). /admin, /api and the public /covers stay outside locale routing. */
export default createMiddleware(routing);

export const config = {
  matcher: ['/((?!api|admin|covers|_next|_vercel|.*\\..*).*)'],
};
