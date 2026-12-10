// AUTH-VI-3D-FIX-1: targeted regression tests for the amended VI-1 source-tree asset policy
// (tests/support/source-assets.ts, used by tests/unit/vi1-assets.test.ts). They show that the original assertion
// flags exactly the approved VI-3A runtime inventory, that the amendment exempts exactly that inventory (by exact
// normalized path, and images only while their bytes match), and that every other prohibition still holds.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IMAGE_IDS } from '../../src/client/mascot/rig.ts';
import {
  APPROVED_MASCOT_IMAGES,
  APPROVED_MASCOT_INVENTORY,
  APPROVED_RUNTIME_INVENTORY,
  APPROVED_VI4_IMAGES,
  APPROVED_FINAL_POLISH_IMAGES,
  digestUnder,
  forbiddenSourcePaths,
  normalize,
  originallyForbidden,
} from '../support/source-assets.ts';

const srcDir = join(import.meta.dirname, '../../src');
const realFiles = () => readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
const realDigest = digestUnder(srcDir);
/** A digest that answers the approved hash for approved images (bytes unchanged) and never matches otherwise. */
const goodDigest = (rel: string) => APPROVED_MASCOT_IMAGES[rel] ?? APPROVED_VI4_IMAGES[rel] ?? APPROVED_FINAL_POLISH_IMAGES[rel] ?? 'not-approved';

describe('AUTH-VI-3D-FIX-1 source-tree asset policy', () => {
  it('1. the original VI-1 assertion flags exactly the approved VI-3A runtime inventory', () => {
    const flagged = realFiles().filter(originallyForbidden).map(normalize).sort();
    // VI-4 (owner-authorized photography): the inventory is the 22 VI-3A paths plus the 15 VI-4 photographs;
    // AUTH-DEMO-FINAL-POLISH adds the 10 files of the owner-supplied AI pack (47).
    expect(flagged).toEqual([...APPROVED_RUNTIME_INVENTORY]);
    expect(APPROVED_MASCOT_INVENTORY).toHaveLength(22);
    expect(flagged).toHaveLength(47);
  });

  it('2. the amended assertion accepts exactly the authorized inventory, and nothing else is exempted', () => {
    const files = realFiles();
    expect(forbiddenSourcePaths(files, realDigest)).toEqual([]);
    const exempted = files.filter(originallyForbidden).filter((f) => !forbiddenSourcePaths([f], realDigest).length).map(normalize).sort();
    expect(exempted).toEqual([...APPROVED_RUNTIME_INVENTORY]);
    // The inventory is the runtime's own image list (rig.ts) and the two source files with their two directories.
    expect(Object.keys(APPROVED_MASCOT_IMAGES).sort()).toEqual(IMAGE_IDS.map((id) => `client/assets/mascot/tortue_${id}.webp`).sort());
    // Every approved image under src/ matches its verified SHA-256.
    for (const [rel, sha] of Object.entries({ ...APPROVED_MASCOT_IMAGES, ...APPROVED_VI4_IMAGES, ...APPROVED_FINAL_POLISH_IMAGES })) expect(realDigest(rel), rel).toBe(sha);
  });

  it('3. unexpected mascot files stay prohibited (no directory, prefix or case exemption)', () => {
    const extra = [
      'client/mascot/Extra.tsx',
      'client/mascot/rig.ts.bak',
      'client/mascot/sub/rig.ts',
      'client/Mascot/rig.ts',
      'client/screens/MascotDebug.tsx',
      'client/assets/mascot/tortue_new.webp',
      'client/assets/mascot/sub/tortue_bd.webp',
      'client/assets/mascot/TORTUE_BD.webp',
      'client/assets/mascot/tortue_bd.png',
      'client/assets/mascot2',
      'server/mascot.ts',
    ];
    expect(forbiddenSourcePaths(extra, goodDigest)).toEqual(extra);
  });

  it('4. unexpected WebP files stay prohibited anywhere else', () => {
    const webps = ['client/assets/brand/icon.webp', 'client/assets/photo.webp', 'client/tortue_bd.webp', 'client/assets/tortue_bd.webp', 'server/x.WEBP'];
    expect(forbiddenSourcePaths(webps, goodDigest)).toEqual(webps);
  });

  it('5. PSD, archive, studio, Brand Lab, lockup, sheet and other HTML material stay prohibited', () => {
    const bad = [
      'client/assets/mascot/tortue.psd',
      'client/assets/mascot/handoff.zip',
      'client/assets/mascot/Mascot_Studio_v0.3.html',
      'client/mascot/studio.html',
      'client/mascot/motion-sheet.gif',
      'client/brand-lab.png',
      'client/assets/brand/lockup-horizontal.png',
      'client/assets/brand/wordmark-dark.png',
      'client/assets/brand/app-icon-approved.png',
      'client/preview.html',
      'client/anim.lottie',
      'client/clip.mp4',
    ];
    expect(forbiddenSourcePaths(bad, goodDigest)).toEqual(bad);
    // The application page itself is still allowed, as before.
    expect(forbiddenSourcePaths(['client/index.html'], goodDigest)).toEqual([]);
  });

  it('6. modified artist bytes are detected (a real copy with one byte changed)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'vi3d-fix1-'));
    try {
      const rels = Object.keys(APPROVED_MASCOT_IMAGES);
      for (const rel of rels) {
        mkdirSync(join(tmp, 'client', 'assets', 'mascot'), { recursive: true });
        copyFileSync(join(srcDir, ...rel.split('/')), join(tmp, ...rel.split('/')));
      }
      const digest = digestUnder(tmp);
      expect(forbiddenSourcePaths(rels, digest)).toEqual([]);
      const target = 'client/assets/mascot/tortue_tete.webp';
      const bytes = readFileSync(join(tmp, ...target.split('/')));
      bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 0x01, bytes.length - 1);
      writeFileSync(join(tmp, ...target.split('/')), bytes);
      expect(forbiddenSourcePaths(rels, digest)).toEqual([target]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('7. Windows and Linux path forms are judged identically', () => {
    for (const rel of APPROVED_RUNTIME_INVENTORY) {
      const win = rel.replace(/\//g, '\\');
      expect(forbiddenSourcePaths([win], goodDigest), win).toEqual([]);
      expect(forbiddenSourcePaths([rel], goodDigest), rel).toEqual([]);
    }
    const winBad = ['client\\mascot\\Extra.tsx', 'client\\assets\\mascot\\tortue_new.webp', 'client\\preview.html', 'client\\assets\\mascot\\tortue.psd'];
    expect(forbiddenSourcePaths(winBad, goodDigest)).toEqual(winBad);
    // A Windows-form approved image whose bytes changed is still caught.
    expect(forbiddenSourcePaths(['client\\assets\\mascot\\tortue_bd.webp'], () => 'changed')).toEqual(['client\\assets\\mascot\\tortue_bd.webp']);
    // The digest reads the same file whichever separator the listing used.
    expect(realDigest(normalize('client\\assets\\mascot\\tortue_bd.webp'))).toBe(APPROVED_MASCOT_IMAGES['client/assets/mascot/tortue_bd.webp']);
  });
});
