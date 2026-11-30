import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { listIssues } from '@/modules/issues/server';
import { requireAdminPage } from '../_lib/guard';
import { ADMIN_STRINGS } from '../_lib/strings';
import { IssueRow } from './_components/issue-row';
import { LIST_PATH, noticeOf, pathOf, requestedYear } from './_lib/list-address';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.issues.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** SCR-01 — the list of Issues (sad.md flow 5, AC-07): only the open year's rows and Covers are loaded. */
export default async function IssuesPage({ searchParams }: Props) {
  await requireAdminPage(pathOf(await searchParams));
  const params = await searchParams;
  const S = ADMIN_STRINGS.issues;
  const list = await listIssues(requestedYear(params));
  const notice = noticeOf(params);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{S.heading}</h1>
        <Button asChild>
          <Link href={`${LIST_PATH}/new`}>{S.create}</Link>
        </Button>
      </div>

      {notice && (
        <Alert role={notice.kind} variant={notice.kind === 'alert' ? 'destructive' : 'default'}>
          {notice.text}
        </Alert>
      )}

      {list.years.length === 0 ? (
        <p>{S.empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {list.years.map((year) =>
            year === list.openYear ? (
              <section key={year} aria-labelledby={`year-${year}`} className="flex flex-col gap-3">
                <h2 id={`year-${year}`} className="text-xl font-semibold">
                  ▾ {year}
                </h2>
                <ul className="flex flex-col gap-3">
                  {list.issues.map((issue, i) => (
                    <IssueRow key={issue.key} issue={issue} eager={i === 0} />
                  ))}
                </ul>
              </section>
            ) : (
              <h2 key={year} className="text-xl font-semibold">
                <Link href={`${LIST_PATH}?year=${year}`} className="underline-offset-4 hover:underline">
                  ▸ {year}
                </Link>
              </h2>
            ),
          )}
        </div>
      )}
    </div>
  );
}
