import { NotFoundError } from '@/shared/errors';
import { parseIssueKey, type IssueKey } from '../domain/issue-key';
import { isLanguage, parseCoverSize, type CoverSize, type Language } from '../domain/language';
import type { IssuePageReader } from './issue-page';

/** Port over the stored Cover pictures (implemented by infra over COVERS_DIR). */
export interface CoverFiles {
  /** A tag that changes whenever the file is replaced; null when the file is missing. */
  version(lang: Language, key: IssueKey, size: CoverSize): Promise<string | null>;
  read(lang: Language, key: IssueKey, size: CoverSize): Promise<Uint8Array | null>;
}

export type PublicCover = { kind: 'not-modified'; etag: string } | { kind: 'file'; bytes: Uint8Array; etag: string };

/** One message for every miss: an unpublished variant's Cover looks exactly like a missing one (AC-07). */
const NOT_FOUND = 'Cover not found';

function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(',').some((tag) => {
    const t = tag.trim();
    return t === '*' || t === etag || t === `W/${etag}`;
  });
}

/**
 * A public Cover picture (ADR-0002): only a Published variant's Cover leaves the server.
 * Answers not-modified when the browser already holds the current version.
 */
export async function getPublicCover(
  reader: Pick<IssuePageReader, 'findPublishedVariant'>,
  files: CoverFiles,
  langText: string,
  keyText: string,
  sizeText: string,
  ifNoneMatch?: string,
): Promise<PublicCover> {
  const key = parseIssueKey(keyText);
  const size = parseCoverSize(sizeText);
  if (!isLanguage(langText) || !key || !size) throw new NotFoundError(NOT_FOUND);
  if (!(await reader.findPublishedVariant(langText, key))) throw new NotFoundError(NOT_FOUND);
  const version = await files.version(langText, key, size);
  if (version === null) throw new NotFoundError(NOT_FOUND);
  const etag = `"${version}"`;
  if (matches(ifNoneMatch, etag)) return { kind: 'not-modified', etag };
  const bytes = await files.read(langText, key, size);
  if (!bytes) throw new NotFoundError(NOT_FOUND);
  return { kind: 'file', bytes, etag };
}
