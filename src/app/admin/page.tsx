import { requireAdminPage } from './_lib/guard';

export default async function AdminHomePage() {
  await requireAdminPage('/admin');
  return <h1 className="text-2xl font-bold">Адмінка ЗСЖ</h1>;
}
