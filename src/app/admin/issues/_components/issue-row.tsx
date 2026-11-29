import { LANGUAGES, type IssueList } from '@/modules/issues';
import { VariantCell } from './variant-cell';

/** IssueRow (screens.md SCR-01): «№7–8, 2026» and its uk then ru cells; anchored by its key. */
export function IssueRow({ issue, eager }: { issue: IssueList['issues'][number]; eager?: boolean }) {
  return (
    <li id={issue.key} className="scroll-mt-4 rounded-lg border p-3">
      <h3 className="mb-3 font-semibold">{issue.label}</h3>
      <div className="flex flex-col gap-3 md:flex-row md:gap-6 md:[&>*]:flex-1">
        {LANGUAGES.map((language) => (
          <VariantCell
            key={language}
            issueKey={issue.key}
            language={language}
            variant={issue.variants[language]}
            eager={eager}
          />
        ))}
      </div>
    </li>
  );
}
