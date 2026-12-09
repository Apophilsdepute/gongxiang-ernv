// VI-1: the committed brand assets are byte-identical to the approved runtime derivatives in the
// owner's private handoff manifest, and no private or unauthorized material is present under src/.
// AUTH-VI-3D-FIX-1: the only material VI-3A authorized under src/ is exempt by exact path (the 18 approved
// mascot images, each while its bytes match its verified SHA-256, the two runtime source files and their two
// parent directories); every other VI-1 prohibition is unchanged (tests/support/source-assets.ts).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { digestUnder, forbiddenSourcePaths } from '../support/source-assets.ts';

const srcDir = join(import.meta.dirname, '../../src');
const brandDir = join(srcDir, 'client/assets/brand');

/** SHA-256 values from the handoff's SHA256SUMS.txt (`brand/icons/…`), verified at VI-1. */
const MANIFEST: Record<string, string> = {
  'favicon.ico': 'c0c8d5ff1d620f05549897fd61946a152a733c976275ea348fc6b067f0078b4e',
  'icon-32.png': '15d60d79095ff6d919e98147609d136bdc5993081b549cf4e878fc15373f16fc',
  'icon-192.png': '42f3cc7b2adfb8c026a5519f2d5706477fd79c18ab0f730924354ae27a01caa4',
  'icon-512.png': '0ec3bc8faa4c9ce55f2bbf69e393e980d599d740087d1831e1ef1a3019bee6cf',
};

describe('VI-1 brand assets', () => {
  it('contains exactly the four approved icon derivatives', () => {
    expect(readdirSync(brandDir).sort()).toEqual(Object.keys(MANIFEST).sort());
  });

  it.each(Object.entries(MANIFEST))('%s matches the manifest SHA-256', (name, sha) => {
    const digest = createHash('sha256').update(readFileSync(join(brandDir, name))).digest('hex');
    expect(digest).toBe(sha);
  });

  it('has no PSD, lockup, studio, archive or unauthorized mascot material under src/ (only the exact VI-3A runtime inventory)', () => {
    const files = readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
    expect(forbiddenSourcePaths(files, digestUnder(srcDir))).toEqual([]);
  });

  it('references the icons only from index.html, as local relative paths', () => {
    const html = readFileSync(join(srcDir, 'client/index.html'), 'utf8');
    const hrefs = [...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThanOrEqual(5);
    for (const h of hrefs) expect(h).toMatch(/^\.\/assets\/brand\/[a-z0-9-]+\.(ico|png)$/);
  });
});
