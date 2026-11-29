/**
 * In-memory fakes of the Admin ports (admin-ports.ts). They refuse like the database and the disk will:
 * a held number → ConflictError issue_exists, a taken language → language_taken, a published variant →
 * variant_published, a missing row → NotFoundError. One shared state, so the reader sees the store's writes.
 */
import { ConflictError, NotFoundError } from '@/shared/errors';
import type { CoverHeader } from '../domain/cover-rules';
import { canDelete, deletesIssue } from '../domain/delete-rule';
import { formatIssueKey, type IssueKey } from '../domain/issue-key';
import type { CoverSize } from '../domain/language';
import type {
  ArticleCounts,
  Clock,
  CoverCopies,
  CoverProcessor,
  CoverRef,
  CoverStore,
  IssueConflict,
  IssueListReader,
  IssueStore,
  NewIssueRow,
  StoredVariant,
} from './admin-ports';

export type FakeState = {
  issues: Map<string, NewIssueRow>;
  /** `${year}:${number}` → issue id */
  numbers: Map<string, string>;
  variants: Map<string, StoredVariant>;
  /** `${variantId}/${version}` → copies */
  files: Map<string, CoverCopies>;
};

const conflict = (message: string, details: IssueConflict) => new ConflictError(message, details);
const keyOf = (i: NewIssueRow): IssueKey => ({ year: i.year, low: i.numberLow, high: i.numberHigh });
const variantsOf = (state: FakeState, issueId: string) =>
  [...state.variants.values()].filter((v) => v.issueId === issueId);

/** Bytes a fake processor reads as a picture header: JSON of the header. */
export function fakePicture(header: Partial<CoverHeader> = {}): Uint8Array {
  const h = { format: 'jpeg', width: 1200, height: 1700, ...header };
  return new TextEncoder().encode(JSON.stringify(h));
}

export function fakeIssueStore(state: FakeState): IssueStore<null> {
  const holderOf = (year: number, numbers: readonly number[]) => {
    for (const n of numbers) {
      const id = state.numbers.get(`${year}:${n}`);
      if (id) return keyOf(state.issues.get(id)!);
    }
    return null;
  };
  const variant = (id: string) => {
    const v = state.variants.get(id);
    if (!v) throw new NotFoundError('The variant no longer exists');
    return v;
  };
  return {
    async findHolder(year, numbers) {
      return holderOf(year, numbers);
    },
    async createIssue({ issue, numbers, variants }) {
      const holder = holderOf(issue.year, numbers);
      if (holder)
        throw conflict('This Issue already exists', {
          reason: 'issue_exists',
          holder_key: formatIssueKey(holder),
        });
      state.issues.set(issue.id, { ...issue });
      for (const n of numbers) state.numbers.set(`${issue.year}:${n}`, issue.id);
      for (const v of variants) state.variants.set(v.id, { ...v, issueId: issue.id, publishedAt: null });
    },
    async findIssue(key) {
      const issue = [...state.issues.values()].find(
        (i) => i.year === key.year && i.numberLow === key.low && i.numberHigh === key.high,
      );
      return issue ? { ...issue, variants: variantsOf(state, issue.id).map((v) => ({ ...v })) } : null;
    },
    async addVariant(issueId, row) {
      if (!state.issues.has(issueId)) throw new NotFoundError('The Issue no longer exists');
      const taken = variantsOf(state, issueId).find((v) => v.language === row.language);
      if (taken)
        throw conflict('This language already has a variant', {
          reason: 'language_taken',
          variant_id: taken.id,
        });
      state.variants.set(row.id, { ...row, issueId, publishedAt: null });
    },
    async replaceCoverVersion(variantId, version) {
      const v = variant(variantId);
      const old = v.coverVersion;
      v.coverVersion = version;
      return old;
    },
    async deleteVariant(variantId, confirmed) {
      const v = variant(variantId);
      if (!canDelete(v))
        throw conflict('A published variant cannot be deleted', { reason: 'variant_published' });
      if (confirmed && deletesIssue(variantsOf(state, v.issueId).length - 1) !== confirmed.issueDeleted)
        throw conflict('The Issue changed meanwhile', { reason: 'issue_changed' });
      state.variants.delete(variantId);
      const issueDeleted = deletesIssue(variantsOf(state, v.issueId).length);
      if (issueDeleted) {
        state.issues.delete(v.issueId);
        for (const [k, id] of state.numbers) if (id === v.issueId) state.numbers.delete(k);
      }
      return { issueDeleted, coverVersion: v.coverVersion };
    },
    async withLockedVariant(variantId, fn) {
      return fn({ ...variant(variantId) }, null);
    },
  };
}

export function fakeIssueListReader(state: FakeState): IssueListReader {
  return {
    async years() {
      return [...new Set([...state.issues.values()].map((i) => i.year))].sort((a, b) => b - a);
    },
    async issuesOfYear(year) {
      return [...state.issues.values()]
        .filter((i) => i.year === year)
        .sort((a, b) => b.numberHigh - a.numberHigh)
        .map((i) => ({
          ...i,
          variants: variantsOf(state, i.id).map((v) => ({
            id: v.id,
            language: v.language,
            coverVersion: v.coverVersion,
            publishedAt: v.publishedAt,
          })),
        }));
    },
    async variantById(id) {
      const v = state.variants.get(id);
      return v ? { ...v, key: keyOf(state.issues.get(v.issueId)!) } : null;
    },
    async liveCovers() {
      return [...state.variants.values()].map((v) => ({ variantId: v.id, version: v.coverVersion }));
    },
  };
}

/** Reads `fakePicture` headers (anything else is unreadable); `process` counts calls and can be told to fail. */
export function fakeCoverProcessor() {
  const calls = { readHeader: 0, process: 0 };
  const control = { failProcessOnCall: 0 };
  const processor: CoverProcessor = {
    async readHeader(bytes) {
      calls.readHeader++;
      try {
        const h = JSON.parse(new TextDecoder().decode(bytes)) as Omit<CoverHeader, 'bytes'>;
        if (typeof h.format !== 'string' || typeof h.width !== 'number') return 'unreadable';
        return { format: h.format, width: h.width, height: h.height, bytes: bytes.byteLength };
      } catch {
        return 'unreadable';
      }
    },
    async process(bytes) {
      calls.process++;
      if (control.failProcessOnCall === calls.process) throw new Error('processing failed');
      return { full: Uint8Array.from([...bytes, 1]), thumb: Uint8Array.from([...bytes, 2]) };
    },
  };
  return Object.assign(processor, { calls, control });
}

export function fakeCoverStore(state: FakeState) {
  const control = { failRemove: false };
  const store: CoverStore = {
    async write(variantId, version, copies) {
      state.files.set(`${variantId}/${version}`, copies);
    },
    async read(variantId, version, size: CoverSize) {
      return state.files.get(`${variantId}/${version}`)?.[size] ?? null;
    },
    async removeVersion(variantId, version) {
      if (control.failRemove) throw new Error('disk error');
      state.files.delete(`${variantId}/${version}`);
    },
    async removeVariant(variantId) {
      if (control.failRemove) throw new Error('disk error');
      for (const k of [...state.files.keys()]) if (k.startsWith(`${variantId}/`)) state.files.delete(k);
    },
    async sweep(live: readonly CoverRef[]) {
      const keep = new Set(live.map((r) => `${r.variantId}/${r.version}`));
      let removed = 0;
      for (const k of [...state.files.keys()])
        if (!keep.has(k)) {
          state.files.delete(k);
          removed++;
        }
      return removed;
    },
  };
  return Object.assign(store, { control });
}

export function fakeArticleCounts(counts: Record<string, number> = {}): ArticleCounts {
  return {
    async countPublished(ids) {
      return new Map(ids.map((id) => [id, counts[id] ?? 0]));
    },
  };
}

export function fixedClock(iso = '2026-11-28T12:00:00Z'): Clock {
  return { now: () => new Date(iso) };
}

/** Every Admin port over one shared in-memory state. */
export function createAdminFakes() {
  const state: FakeState = { issues: new Map(), numbers: new Map(), variants: new Map(), files: new Map() };
  return {
    state,
    store: fakeIssueStore(state),
    reader: fakeIssueListReader(state),
    processor: fakeCoverProcessor(),
    coverStore: fakeCoverStore(state),
    articleCounts: fakeArticleCounts(),
    clock: fixedClock(),
  };
}
