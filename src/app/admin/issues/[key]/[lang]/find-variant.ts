import { notFound } from 'next/navigation';
import { formatIssueKey, isLanguage, parseIssueKey, type Language } from '@/modules/issues';
import { listIssues } from '@/modules/issues/server';

/**
 * The Issue row and language a variant page is about, from the list read (one year): a key that does not
 * parse, an unknown language or a missing Issue is the Admin «page not found».
 */
export async function findIssueRow(keyText: string, langText: string) {
  const key = parseIssueKey(keyText);
  if (!key || !isLanguage(langText)) notFound();
  const list = await listIssues(key.year);
  const issueKey = formatIssueKey(key);
  const row = list.openYear === key.year ? list.issues.find((i) => i.key === issueKey) : undefined;
  if (!row) notFound();
  const language: Language = langText;
  return { row, language, variant: row.variants[language] };
}
