import { LANGUAGES } from '@/modules/issues';
import { createIssue } from '@/modules/issues/server';
import { SESSION_ENDED, refuseRoute, requireAdminAction } from '../../_lib/guard';
import { fileBytes, formatIssueKey, json, keyOf, readUpload, respond, variantBody } from '../_lib/upload';

export const dynamic = 'force-dynamic';

/** createIssue (openapi): the session first, then the size cap, then the form (ADR-0005, AC-12, AC-13). */
export async function POST(req: Request): Promise<Response> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return refuseRoute();
  try {
    const form = await readUpload(req);
    const chosen = [...form.getAll('languages[]'), ...form.getAll('languages')].map(String);
    const languages = [...new Set(chosen)];
    const covers: Record<string, Uint8Array | undefined> = {};
    for (const l of LANGUAGES) if (languages.includes(l)) covers[l] = await fileBytes(form, `cover_${l}`);
    const issue = await createIssue({
      year: String(form.get('year') ?? ''),
      number: String(form.get('number') ?? ''),
      languages,
      covers,
    });
    return json(
      {
        issue: {
          key: formatIssueKey(keyOf(issue)),
          year: issue.year,
          number_low: issue.numberLow,
          number_high: issue.numberHigh,
          variants: issue.variants.map(variantBody),
        },
      },
      201,
    );
  } catch (err) {
    return respond(err);
  }
}
