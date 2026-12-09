// VI-4 (owner-authorized media-format change): the bundled server-only photographs of the media catalogue.
// They live under src/server/media-assets/, are never imported by the client, and are read here only to be
// served by the authorized media route. Each file is pinned by size and SHA-256: a missing or altered file
// fails closed (the route answers 404), it is never served as is.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { RasterFile } from '../domain/media-catalog.ts';

const cache = new Map<string, Buffer | null>();

/** The verified bytes of a catalogue raster, or null when the file is missing or does not match its pin. */
export function rasterBytes(src: RasterFile): Buffer | null {
  const key = `${src.file}:${src.sha256}:${src.bytes}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let out: Buffer | null = null;
  try {
    if (/^[a-z0-9-]+\.webp$/.test(src.file)) {
      const b = readFileSync(new URL(`./media-assets/${src.file}`, import.meta.url));
      if (b.length === src.bytes && createHash('sha256').update(b).digest('hex') === src.sha256) out = b;
    }
  } catch {
    out = null;
  }
  cache.set(key, out);
  return out;
}
