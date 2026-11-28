import { ADMIN_STRINGS } from './_lib/strings';
import { requireAdminPage } from './_lib/guard';

/** SCR-02 — the Admin area start page. Section links arrive with issue-create and article-search. */
export default async function AdminHomePage() {
  await requireAdminPage('/admin');
  return <h1 className="text-2xl font-bold">{ADMIN_STRINGS.start.heading}</h1>;
}
