import { notFound } from 'next/navigation';
import { requireAdminPage } from '../_lib/guard';

/**
 * Any Admin address with no page. The guard runs first, so a Visitor gets the same sign-in form as
 * for an existing address; only a valid session is told the page was not found (AC-04).
 */
export default async function MissingAdminPage({ params }: { params: Promise<{ missing: string[] }> }) {
  await requireAdminPage(`/admin/${(await params).missing.map(encodeURIComponent).join('/')}`);
  notFound();
}
