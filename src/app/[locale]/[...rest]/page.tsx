import { notFound } from 'next/navigation';

/**
 * Every public address no page claims — including the Admin area's name under a language prefix, since the
 * Admin area exists in no language version (admin-login AC-06, sad.md §6 flow 8) — renders the localized
 * «page not found» (SCR-03), not the framework's built-in 404. The layout has already set the locale.
 */
export default async function CatchAll({ params }: { params: Promise<{ locale: string; rest: string[] }> }) {
  await params;
  notFound();
}
