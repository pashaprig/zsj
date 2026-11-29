/**
 * Cover copies on the VPS disk (ADR-0002): `COVERS_DIR/<variant id>/<version>-<size>.webp`.
 * New files are written as `.tmp` and renamed; files are never overwritten in place; the database's
 * cover_version decides which pair is live, and the startup sweep removes every other file in the variant-id
 * folders — never a root entry that is not a variant id, and nothing at all when no Cover is live.
 */
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
// 'path', not 'node:path': Turbopack (Next 16.4) panics on 'node:path' in the instrumentation graph.
import path from 'path';
import type { CoverRef, CoverStore } from '../application/admin-ports';
import type { CoverSize } from '../domain/language';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIZES: readonly CoverSize[] = ['full', 'thumb'];

const isUuid = (value: string) => UUID_RE.test(value);

function requireUuid(value: string, what: string): string {
  if (!isUuid(value)) throw new Error(`Invalid Cover ${what}`);
  return value;
}

const fileName = (version: string, size: CoverSize) => `${version}-${size}.webp`;

const isMissing = (err: unknown) => (err as NodeJS.ErrnoException)?.code === 'ENOENT';

export function createDiskCoverStore(root: string): CoverStore {
  const dirOf = (variantId: string) => path.join(root, requireUuid(variantId, 'variant id'));

  return {
    async write(variantId, version, copies) {
      const dir = dirOf(variantId);
      requireUuid(version, 'version');
      await mkdir(dir, { recursive: true });
      for (const size of SIZES) {
        const final = path.join(dir, fileName(version, size));
        await writeFile(`${final}.tmp`, copies[size]);
        await rename(`${final}.tmp`, final);
      }
    },

    async read(variantId, version, size) {
      if (!isUuid(variantId) || !isUuid(version)) return null;
      try {
        return new Uint8Array(await readFile(path.join(root, variantId, fileName(version, size))));
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
    },

    async removeVersion(variantId, version) {
      const dir = dirOf(variantId);
      requireUuid(version, 'version');
      for (const size of SIZES) await rm(path.join(dir, fileName(version, size)), { force: true });
    },

    async removeVariant(variantId) {
      await rm(dirOf(variantId), { recursive: true, force: true });
    },

    async sweep(live: readonly CoverRef[]) {
      // Nothing live while Cover folders exist means an empty or wrong database, not a site without
      // Covers: removing everything would lose the whole archive (spec §6 Cover durability).
      if (live.length === 0) return 0;
      const keep = new Map<string, Set<string>>();
      for (const { variantId, version } of live) {
        const names = keep.get(variantId) ?? new Set<string>();
        for (const size of SIZES) names.add(fileName(version, size));
        keep.set(variantId, names);
      }

      let removed = 0;
      let entries;
      try {
        entries = await readdir(root, { withFileTypes: true });
      } catch (err) {
        if (isMissing(err)) return 0;
        throw err;
      }
      for (const entry of entries) {
        // Only variant-id folders are ours; anything else under the root is left alone.
        if (!isUuid(entry.name)) continue;
        const full = path.join(root, entry.name);
        const names = entry.isDirectory() ? keep.get(entry.name) : undefined;
        if (!names) {
          await rm(full, { recursive: true, force: true });
          removed++;
          continue;
        }
        for (const file of await readdir(full)) {
          if (names.has(file)) continue;
          await rm(path.join(full, file), { recursive: true, force: true });
          removed++;
        }
      }
      return removed;
    },
  };
}
