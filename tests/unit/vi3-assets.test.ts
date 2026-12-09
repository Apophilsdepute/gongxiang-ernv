// VI-3A: the 18 mascot images are the artist's originals, byte for byte (SHA-256 from the owner's verified handoff
// manifest), and nothing private (the PSD, the studio or Brand Lab HTML, the motion sheet, the handoff archive) is
// in the repository's source tree.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IMAGE_IDS } from '../../src/client/mascot/rig.ts';

const root = join(import.meta.dirname, '..', '..');
const DIR = join(root, 'src', 'client', 'assets', 'mascot');
const MANIFEST: Record<string, string> = {
  bandeau: '41f06fc46098b183864cd192f394c8cb494b7cca97ce17c0afcd0bb273ddbccb',
  bd: '12eb1579da7dcf96a478ee47035c2bc7777002ad0cd76f2b6c8fd9097b4a82eb',
  bg: 'e18a6698f2897f9d392d7b99a90858c8a153fafaf3c0303513e93b84a8c55a3f',
  full_body: 'df57dca60039573bcef8fca3189a841458b863477d2ea7868fc5120ec972be1d',
  fullbod2: '3e50d679bd209b4a6a00ffbef3516c40b5e32af107c917a02b6be521e384fcd9',
  pd: '5ac5517ffc809115b64e332d8305e0274153515623dc8bfba5b60b28ff842872',
  pg: '0673387c2a5657e4bc7a63d7f20c3f9c4197e3daf934f7950638674b8e37c85f',
  qcasquette: 'cbeb94b13b4ed7fda8be6b48d1308a23bf0414d3e2624d38cc7fc36e80436e15',
  queue: '9e4de13e20deb830c53d424e504cb8e609204936f1b8cb83750905d8bbbf8879',
  sac: '01ee1ba89a03471061c994a8e60f724d0639c0a9bb3c9275c55d7f5513cc4d55',
  shell: '9065e115634affb00ede7880c2749a5071b35192974a381c4706a6c4c6b0b62b',
  tete: '40dca72d4e90b88bf6d33cf1ff42a62372b4f621fc79d7fbe141f1f97adc1315',
  v1: 'b3faaf153bdb65d7a79ba81bcc1d5f7e365e111f5af99c291a2542cc923ec8ce',
  v2: '8fa559cc37f7c5e71c770f369336f410bcae81150e9b84c3c6715ad287670016',
  v3: 'dc94c169ea037e35f148648a61ad0118783872ee4de5b8fb0fb38864f69ffe8c',
  v4: '009a9f2cc149c48fee32810a9d138b24e57ea33a1c202c875c54cfffa98b1e13',
  ventre: '43e80ddfebaf352340e3bd3ee3807844d0eeb0d9bf04b9ef5e345bccd9446fa5',
  ventre2: '40386d03fbd7d5f17eb3970999690837b21fb8ddb89192272d5e97023afce28a',
};

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

describe('VI-3A mascot assets', () => {
  it('holds exactly the 18 artist originals, byte-identical to the verified manifest', () => {
    const files = readdirSync(DIR).sort();
    expect(files).toEqual(Object.keys(MANIFEST).map((k) => `tortue_${k}.webp`).sort());
    for (const [id, sha] of Object.entries(MANIFEST)) {
      const got = createHash('sha256').update(readFileSync(join(DIR, `tortue_${id}.webp`))).digest('hex');
      expect(got, id).toBe(sha);
    }
    expect([...IMAGE_IDS].sort()).toEqual(Object.keys(MANIFEST).sort());
  });

  it('every image is a 600 × 617 WebP with alpha', () => {
    for (const id of Object.keys(MANIFEST)) {
      const b = readFileSync(join(DIR, `tortue_${id}.webp`));
      expect(b.subarray(0, 4).toString('latin1')).toBe('RIFF');
      const kind = b.subarray(8, 16).toString('latin1');
      let w: number, h: number, alpha: boolean;
      if (kind === 'WEBPVP8X') {
        alpha = (b[20]! & 0x10) !== 0;
        w = 1 + b.readUIntLE(24, 3);
        h = 1 + b.readUIntLE(27, 3);
      } else {
        expect(kind, id).toBe('WEBPVP8L'); // lossless: signature 0x2f, 14-bit width-1, 14-bit height-1, alpha bit
        expect(b[20]).toBe(0x2f);
        const bits = b.readUInt32LE(21);
        w = 1 + (bits & 0x3fff);
        h = 1 + ((bits >>> 14) & 0x3fff);
        alpha = ((bits >>> 28) & 1) === 1;
      }
      expect([w, h, alpha], id).toEqual([600, 617, true]);
    }
  });

  it('no private source (PSD, studio or Brand Lab HTML, motion sheet, archive) is under src/ or tests/', () => {
    // AUTH-VI-3-PORTABILITY-FIX-1: path.relative() uses backslashes on Windows; normalize before the existing assertions.
    const all = [...walk(join(root, 'src')), ...walk(join(root, 'tests'))].map((f) => relative(root, f).replace(/\\/g, '/'));
    expect(['src\\client\\index.html', 'tests\\mascot-harness\\index.html'].map((f) => f.replace(/\\/g, '/'))).toEqual(['src/client/index.html', 'tests/mascot-harness/index.html']);
    expect(all.filter((f) => /\.(psd|zip|jpe?g)$/i.test(f) || /(studio|brand_?lab|motion_sheet|handoff)[^/]*\.(html?|png|webp)$/i.test(f))).toEqual([]);
    expect(all.filter((f) => /\.html$/i.test(f))).toEqual(['src/client/index.html', 'tests/mascot-harness/index.html']);
  });

  it('NOTICE.md lists the mascot files under the existing artist notice', () => {
    const notice = readFileSync(join(root, 'NOTICE.md'), 'utf8');
    for (const id of Object.keys(MANIFEST)) expect(notice).toContain(`tortue_${id}.webp`);
  });
});
