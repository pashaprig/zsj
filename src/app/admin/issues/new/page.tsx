import type { Metadata } from 'next';
import { requireAdminPage } from '../../_lib/guard';
import { ADMIN_STRINGS } from '../../_lib/strings';
import { CreateIssueForm } from './create-issue-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.createIssue.title };

/** SCR-02 — create an Issue (sad.md flow 1, AC-01–AC-04, AC-13). */
export default async function NewIssuePage() {
  await requireAdminPage('/admin/issues/new');
  return <CreateIssueForm currentYear={new Date().getFullYear()} />;
}
