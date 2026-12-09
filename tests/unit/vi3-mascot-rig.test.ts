// VI-3A: the runtime rig reproduces Mascot Studio v0.3 exactly (D-VI-3-1). The fixture was sampled from the studio
// itself in Chromium (DOMMatrix) at its default settings: 9 presets × 24 phases, every layer matrix, the face,
// the pose and the active layers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ANIMATIONS, DEFINITIONS, IDENTITY, ORDER, PRESETS, RECOMMENDED_POSE, STATIC_IMAGE,
  apply, drawRig, layerActive, layerMatrices, motion, type Ctx, type Images, type Preset,
} from '../../src/client/mascot/rig.ts';

type Sample = { preset: Preset; t: number; face: string; pose: string; active: string[]; mats: Record<string, number[]> };
const FIXTURE = join(import.meta.dirname, '..', 'fixtures', 'vi3-studio-samples.json');
const all = (JSON.parse(readFileSync(FIXTURE, 'utf8')) as { samples: Sample[] }).samples;

describe('VI-3A mascot rig (studio v0.3 port)', () => {
  it('keeps the studio layer order, parents and pivots', () => {
    expect(ORDER).toEqual(['shell', 'queue', 'bd', 'pd', 'pg', 'ventre', 'ventre2', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete', 'face']);
    expect(DEFINITIONS.find((d) => d[0] === 'face')).toEqual(['face', 'tete', 307, 201]);
    expect(DEFINITIONS.find((d) => d[0] === 'qcasquette')).toEqual(['qcasquette', 'tete', 307, 139]);
    expect(DEFINITIONS.filter((d) => d[1] === 'root')).toHaveLength(11);
  });

  it('keeps the eight animations, durations and recommended poses', () => {
    expect(ANIMATIONS).toEqual(['idle', 'blink', 'greeting', 'celebrate', 'speaking', 'laugh', 'walk', 'think']);
    expect(PRESETS).toEqual({ static: 1, idle: 4.8, blink: 3, greeting: 2.8, celebrate: 2.6, speaking: 2.4, laugh: 2.6, walk: 1.4, think: 3.6 });
    expect(Object.entries(RECOMMENDED_POSE).filter(([, p]) => p === 'raised').map(([k]) => k)).toEqual(['greeting', 'celebrate']);
    expect(STATIC_IMAGE).toEqual({ raised: 'full_body', relaxed: 'fullbod2' });
  });

  it(`matches every sampled studio frame (${all.length} samples)`, () => {
    expect(all.length).toBe(9 * 24);
    let worst = 0;
    for (const s of all) {
      const m = motion(s.preset, s.t);
      expect(m.face, `${s.preset} t=${s.t}`).toBe(s.face);
      expect(RECOMMENDED_POSE[s.preset]).toBe(s.pose);
      expect(ORDER.filter((id) => layerActive(s.preset, id))).toEqual(s.active);
      const mats = layerMatrices(m);
      for (const id of ORDER) {
        const q = mats[id];
        const got = [q.a, q.b, q.c, q.d, q.e, q.f];
        const want = s.mats[id]!;
        got.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - want[i]!))));
      }
    }
    // Measured worst case 5.8e-5 (in 600 × 617 canvas units, about 1/17 000 of a pixel): Chromium's DOMMatrix keeps the
    // studio's scale factors at single precision; the port keeps doubles. Any real formula difference is far larger.
    expect(worst).toBeLessThan(1e-4);
  });

  it('uses the split torso and both feet only for Walk', () => {
    expect(layerActive('walk', 'ventre2')).toBe(false);
    expect(layerActive('walk', 'pd') && layerActive('walk', 'pg') && layerActive('walk', 'ventre')).toBe(true);
    for (const p of ANIMATIONS.filter((a) => a !== 'walk')) {
      expect([layerActive(p, 'ventre'), layerActive(p, 'pd'), layerActive(p, 'pg'), layerActive(p, 'ventre2')]).toEqual([false, false, false, true]);
    }
  });

  it('draws the layers back to front, the relaxed arm from fullbod2 and the face named by the motion', () => {
    const drawn: string[] = [];
    const tagged = Object.fromEntries(
      ['shell', 'queue', 'bd', 'pd', 'pg', 'ventre', 'ventre2', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete', 'v1', 'v2', 'v3', 'v4', 'full_body', 'fullbod2']
        .map((k) => [k, { k }]),
    ) as unknown as Images;
    const noop = () => {};
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k) => (k === 'drawImage' ? (img: { k: string }) => drawn.push(img.k) : k in o ? o[k as string] : noop),
      set: (o, k, v) => ((o[k as string] = v), true),
    }) as unknown as Ctx;
    drawRig(ctx, tagged, 'speaking', 0.1);
    expect(drawn).toEqual(['shell', 'queue', 'fullbod2', 'ventre2', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete', motion('speaking', 0.1).face]);
    drawn.length = 0;
    drawRig(ctx, tagged, 'greeting', 0.5);
    expect(drawn).toEqual(['shell', 'queue', 'bd', 'ventre2', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete', 'v1']);
    drawn.length = 0;
    drawRig(ctx, tagged, 'walk', 0.3);
    expect(drawn).toEqual(['shell', 'queue', 'fullbod2', 'pd', 'pg', 'ventre', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete', 'v2']);
  });

  it('is at rest at t = 0 for every animation (identity body matrix)', () => {
    for (const p of ANIMATIONS) {
      const r = motion(p, 0).root;
      const [x, y] = apply(r, 300, 580);
      if (p === 'celebrate') continue; // the studio scales Celebrate by fit = 0.88 around the feet
      expect([r.a, r.b, r.c, r.d].map((v) => +v.toFixed(9))).toEqual([IDENTITY.a, 0, 0, IDENTITY.d]);
      expect([+x.toFixed(6), +y.toFixed(6)]).toEqual([300 + (p === 'walk' ? 12 : 0), 580]);
    }
  });
});
