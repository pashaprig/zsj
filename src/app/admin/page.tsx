import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ADMIN_STRINGS } from './_lib/strings';
import { requireAdminPage } from './_lib/guard';

/** SCR-02 (admin-login) / SCR-07 (issue-create) — the Admin area start page with its section links. */
export default async function AdminHomePage() {
  await requireAdminPage('/admin');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{ADMIN_STRINGS.start.heading}</h1>
      <nav>
        <ul className="flex flex-col gap-2">
          <li>
            <Button asChild variant="link" className="px-0">
              <Link href="/admin/issues">{ADMIN_STRINGS.start.issues}</Link>
            </Button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
