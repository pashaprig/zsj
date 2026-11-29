import Link from 'next/link';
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
            <Link href="/admin/issues" className="underline underline-offset-4">
              {ADMIN_STRINGS.start.issues}
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
