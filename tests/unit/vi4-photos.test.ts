// VI-4 (owner decisions: unified public identity; photography integration): the approved photographs are wired
// consistently. The catalogue photographs are server-only, pinned and fail closed; the client labels exactly the
// served photographs as AI-generated; portraits exist only for personas with a suitable generic portrait.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIVITY_PHOTOS, PHOTO_ASSET_IDS as CLIENT_PHOTO_IDS, portraitOf } from '../../src/client/photos.ts';
import { ORDER_CATEGORIES } from '../../src/domain/orders.ts';
import { catalogProblems, MEDIA_CATALOG, PHOTO_ASSET_IDS, type RasterFile } from '../../src/domain/media-catalog.ts';
import { rasterBytes } from '../../src/server/media-files.ts';

const rasters = () => MEDIA_CATALOG.flatMap((e) => ('file' in e.variant.source ? [e.variant.source as RasterFile] : []));

describe('VI-4 photography', () => {
  it('serves six catalogue photographs from pinned server-only files; the others keep their SVG', () => {
    expect(catalogProblems(MEDIA_CATALOG)).toEqual([]);
    expect(rasters()).toHaveLength(6);
    for (const r of rasters()) expect(rasterBytes(r)?.length, r.file).toBe(r.bytes);
  });

  it('fails closed on a changed pin, a wrong size or an unsafe file name', () => {
    const r = rasters()[0]!;
    expect(rasterBytes({ ...r, file: 'nope.webp' })).toBeNull();
    expect(rasterBytes({ ...r, file: '../media-files.ts' })).toBeNull();
    // The real file under a wrong pin is refused (the cache is keyed by the whole pin).
    expect(rasterBytes({ ...r, sha256: '0'.repeat(64) })).toBeNull();
    expect(rasterBytes({ ...r, bytes: r.bytes + 1 })).toBeNull();
    expect(rasterBytes(r)?.length).toBe(r.bytes);
  });

  it('the client labels exactly the catalogue photographs as AI-generated', () => {
    expect([...CLIENT_PHOTO_IDS].sort()).toEqual([...PHOTO_ASSET_IDS].sort());
  });

  it('has one activity photograph per order category, and portraits only for 小陈, 小周 and 小林', () => {
    expect(Object.keys(ACTIVITY_PHOTOS).sort()).toEqual([...ORDER_CATEGORIES].sort());
    for (const n of ['小陈', '小周', '小林']) expect(portraitOf(n), n).toBeTruthy();
    for (const n of ['王阿姨', '李奶奶', '李女士', '审核员 赵老师', '复核员 孙老师', '', null, undefined]) expect(portraitOf(n as string)).toBeUndefined();
  });

  it('the presentation copy names nobody by the retired companion aliases and keeps every bio disclosure', () => {
    const src = readFileSync(join(import.meta.dirname, '../../src/presentation/dataset.ts'), 'utf8');
    expect(src).not.toMatch(/晨光同学|星河同学/);
    const bios = [...src.matchAll(/^\s+(wang|li|chen|zhou|lin): '([^']+)',$/gm)].map((m) => m[2]!);
    expect(bios).toHaveLength(5);
    for (const b of bios) expect(b.endsWith('（虚构人物）'), b).toBe(true);
  });
});
