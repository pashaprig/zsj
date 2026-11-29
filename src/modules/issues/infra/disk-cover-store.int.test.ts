import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { createDiskCoverStore } from './disk-cover-store';

const copies = (tag: number) => ({ full: Uint8Array.of(tag, 1), thumb: Uint8Array.of(tag, 2) });

describe('disk CoverStore over COVERS_DIR (ADR-0002, AC-08, AC-09)', () => {
  let root: string;
  let store: ReturnType<typeof createDiskCoverStore>;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'covers-'));
    store = createDiskCoverStore(root);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const listing = async (dir = root): Promise<string[]> => {
    const out: string[] = [];
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...(await listing(p)));
      else out.push(path.relative(root, p).split(path.sep).join('/'));
    }
    return out.sort();
  };

  it('writes version-named files under the variant id, with no temporary file left', async () => {
    const v = newId();
    const ver = newId();
    await store.write(v, ver, copies(7));
    expect(await listing()).toEqual([`${v}/${ver}-full.webp`, `${v}/${ver}-thumb.webp`]);
    expect(await store.read(v, ver, 'full')).toEqual(Uint8Array.of(7, 1));
    expect(await store.read(v, ver, 'thumb')).toEqual(Uint8Array.of(7, 2));
  });

  it('keeps the old version until it is removed, and reads a missing one as null', async () => {
    const v = newId();
    const [oldVer, newVer] = [newId(), newId()];
    await store.write(v, oldVer, copies(1));
    await store.write(v, newVer, copies(2));
    expect(await listing()).toHaveLength(4);
    await store.removeVersion(v, oldVer);
    expect(await store.read(v, oldVer, 'full')).toBeNull();
    expect(await store.read(v, newVer, 'full')).toEqual(Uint8Array.of(2, 1));
    expect(await store.read(newId(), newId(), 'thumb')).toBeNull();
  });

  it('removes a whole variant, and a missing one is a no-op', async () => {
    const v = newId();
    await store.write(v, newId(), copies(3));
    await store.removeVariant(v);
    expect(await listing()).toEqual([]);
    await expect(store.removeVariant(v)).resolves.toBeUndefined();
    await expect(store.removeVersion(v, newId())).resolves.toBeUndefined();
  });

  it.each(['../etc', 'not-a-uuid', '..', ''])('refuses the variant id «%s» before touching the disk', async (bad) => {
    await expect(store.write(bad, newId(), copies(1))).rejects.toThrow();
    await expect(store.read(bad, newId(), 'full')).resolves.toBeNull();
    await expect(store.removeVariant(bad)).rejects.toThrow();
    await expect(store.write(newId(), bad, copies(1))).rejects.toThrow();
  });

  it('sweeps unreferenced versions, variants and temporary files, keeping only the live ones', async () => {
    const [live, stale, gone] = [newId(), newId(), newId()];
    const [liveVer, staleVer] = [newId(), newId()];
    await store.write(live, liveVer, copies(1));
    await store.write(live, staleVer, copies(2)); // replaced, not yet removed
    await store.write(gone, newId(), copies(3)); // deleted variant
    await writeFile(path.join(root, live, `${newId()}-full.webp.tmp`), 'x'); // crash between write and rename
    await writeFile(path.join(root, 'stray.txt'), 'x');
    await mkdir(path.join(root, stale));

    const removed = await store.sweep([{ variantId: live, version: liveVer }]);
    expect(await listing()).toEqual([`${live}/${liveVer}-full.webp`, `${live}/${liveVer}-thumb.webp`, 'stray.txt']);
    expect(removed).toBeGreaterThanOrEqual(4);
    expect((await readdir(root)).sort()).toEqual([live, 'stray.txt'].sort());
  });

  it('never removes a root entry whose name is not a variant id (a mis-set COVERS_DIR)', async () => {
    const live = newId();
    await store.write(live, newId(), copies(1));
    await mkdir(path.join(root, 'lost+found'));
    await writeFile(path.join(root, 'lost+found', 'keep.bin'), 'x');
    await writeFile(path.join(root, 'notes.txt'), 'x');
    await store.sweep([{ variantId: live, version: newId() }]);
    expect((await readdir(root)).sort()).toEqual([live, 'lost+found', 'notes.txt'].sort());
    expect(await readdir(path.join(root, 'lost+found'))).toEqual(['keep.bin']);
  });

  it('removes nothing when nothing is live but Cover folders exist (an empty or wrong database)', async () => {
    const [a, b] = [newId(), newId()];
    await store.write(a, newId(), copies(1));
    await store.write(b, newId(), copies(2));
    expect(await store.sweep([])).toBe(0);
    expect((await readdir(root)).sort()).toEqual([a, b].sort());
  });
});
