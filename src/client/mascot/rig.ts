// VI-3A (AUTH-VI-3A; VI_3_T0.md §3, D-VI-3-1): the 青助助 mascot rig, ported line by line from the owner-approved
// Mascot Studio v0.3 (the private executable reference; not shipped). Every coordinate, pivot, layer order, duration,
// formula, pose choice, expression and accent below is the studio's own, at its default settings (speed 1,
// strength 1, automatic expression and pose, accents on, split feet only for Walk). Nothing is tuned or optimized.
// Pure and framework-free: no DOM globals at module level, so the rig is unit-tested in Node against values sampled
// from the studio (tests/unit/vi3-mascot-rig.test.ts).

/** The original canvas of every artist layer (600 × 617, drawn at 0,0). */
export const W = 600;
export const H = 617;

/** [id, parent, pivotX, pivotY], back to front: the studio's `definitions` (its initial rig, angle/dx/dy 0). */
export const DEFINITIONS = [
  ['shell', 'root', 373, 370],
  ['queue', 'root', 420, 506],
  ['bd', 'root', 188, 316],
  ['pd', 'root', 224, 517],
  ['pg', 'root', 367, 517],
  ['ventre', 'root', 296, 430],
  ['ventre2', 'root', 296, 430],
  ['bg', 'root', 414, 299],
  ['sac', 'root', 265, 403],
  ['bandeau', 'root', 304, 330],
  ['qcasquette', 'tete', 307, 139],
  ['tete', 'root', 307, 310],
  ['face', 'tete', 307, 201],
] as const;

export type LayerId = (typeof DEFINITIONS)[number][0];
export type FaceId = 'v1' | 'v2' | 'v3' | 'v4';
/** The image names: every layer except the virtual `face`, the four faces and the two full originals. */
export type ImageId = Exclude<LayerId, 'face'> | FaceId | 'full_body' | 'fullbod2';
export const IMAGE_IDS: readonly ImageId[] = [
  'shell', 'queue', 'bd', 'pd', 'pg', 'ventre', 'ventre2', 'bg', 'sac', 'bandeau', 'qcasquette', 'tete',
  'v1', 'v2', 'v3', 'v4', 'full_body', 'fullbod2',
];
export const ORDER: readonly LayerId[] = DEFINITIONS.map((d) => d[0]);

/** The studio's presets: `static` (Neutral) plus the eight approved animations, with their durations in seconds. */
export const PRESETS = {
  static: 1,
  idle: 4.8,
  blink: 3,
  greeting: 2.8,
  celebrate: 2.6,
  speaking: 2.4,
  laugh: 2.6,
  walk: 1.4,
  think: 3.6,
} as const;
export type Preset = keyof typeof PRESETS;
/** The eight approved animations (studio ids; `speaking` is Speak). */
export const ANIMATIONS = ['idle', 'blink', 'greeting', 'celebrate', 'speaking', 'laugh', 'walk', 'think'] as const satisfies readonly Preset[];
export type Animation = (typeof ANIMATIONS)[number];

export type Pose = 'raised' | 'relaxed';
/** The studio's `recommendedPose`: Greeting and Celebrate raised; everything else (Neutral included) relaxed. */
export const RECOMMENDED_POSE: Record<Preset, Pose> = {
  static: 'relaxed',
  idle: 'relaxed',
  blink: 'relaxed',
  greeting: 'raised',
  celebrate: 'raised',
  speaking: 'relaxed',
  laugh: 'relaxed',
  walk: 'relaxed',
  think: 'relaxed',
};
/** The original static illustration for each pose: the approved fallbacks (full_body raised, fullbod2 relaxed). */
export const STATIC_IMAGE: Record<Pose, ImageId> = { raised: 'full_body', relaxed: 'fullbod2' };

// ---------------------------------------------------------------------------------------------------------------
// Matrices. The studio composes every transform with the browser's DOMMatrix; so does the runtime wherever DOMMatrix
// exists, so the drawn pixels are the studio's own (VI_3A_REPORT §3: a double-precision re-implementation differs
// from DOMMatrix by under 1e-4 canvas units, enough to flip sub-pixel sampling on a few edge pixels). `Affine` is the
// same arithmetic in plain doubles, with DOMMatrix's interface and semantics ([a c e; b d f], post-multiplication,
// degrees), used where DOMMatrix does not exist (the Node unit tests).
export type Mat = { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
export interface MatOps extends Mat {
  multiply(n: Mat): MatOps;
  translate(x: number, y: number): MatOps;
  rotate(deg: number): MatOps;
  scale(sx: number, sy?: number): MatOps;
}
export class Affine implements MatOps {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
  constructor(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
  }
  multiply(n: Mat): Affine {
    const m = this;
    return new Affine(
      m.a * n.a + m.c * n.b,
      m.b * n.a + m.d * n.b,
      m.a * n.c + m.c * n.d,
      m.b * n.c + m.d * n.d,
      m.a * n.e + m.c * n.f + m.e,
      m.b * n.e + m.d * n.f + m.f,
    );
  }
  translate(x: number, y: number): Affine {
    return this.multiply(new Affine(1, 0, 0, 1, x, y));
  }
  rotate(deg: number): Affine {
    const r = (deg * Math.PI) / 180;
    return this.multiply(new Affine(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0));
  }
  scale(sx: number, sy: number = sx): Affine {
    return this.multiply(new Affine(sx, 0, 0, sy, 0, 0));
  }
}
/** A fresh identity matrix: the browser's DOMMatrix where it exists (as in the studio), else `Affine`. */
export function newMatrix(): MatOps {
  return typeof DOMMatrix === 'function' ? (new DOMMatrix() as unknown as MatOps) : new Affine();
}
export const IDENTITY: Mat = new Affine();
export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

const tau = 2 * Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export type Motion = {
  root: MatOps;
  angles: Partial<Record<LayerId, number>>;
  x: Partial<Record<LayerId, number>>;
  y: Partial<Record<LayerId, number>>;
  face: FaceId;
};

/** The studio's phase: u = (t / duration) mod 1. */
export const phase = (preset: Preset, t: number) => (t / PRESETS[preset]) % 1;

/** The studio's `motion()` at its default strength (a = 1), automatic pose and expression. */
export function motion(preset: Preset, t: number): Motion {
  const u = phase(preset, t);
  const s = Math.sin(tau * u);
  const a = 1;
  let dy = 0, dx = 0, sc = 1, sx = 1, fit = 1, lean = 0, head = 0, arm = 0, rest = 0, cap = 0;
  const band = 0;
  let tail = 0, footR = 0, footL = 0, footRY = 0, footLY = 0, footRX = 0, footLX = 0;
  let face: FaceId = 'v1';
  if (preset === 'idle') {
    sc = 1 + 0.008 * (1 - Math.cos(tau * u)) * a;
    dy = -1.5 * (1 - Math.cos(tau * u)) * a;
    head = 1.3 * s * a;
    face = u > 0.76 && u < 0.805 ? 'v3' : 'v1';
  }
  if (preset === 'blink') {
    face = u > 0.42 && u < 0.49 ? 'v3' : 'v1';
  }
  if (preset === 'greeting') {
    const env = Math.sin(Math.PI * u) ** 0.65;
    const w = Math.sin(tau * u * 3);
    arm = (-9 + 13 * w) * env * a;
    head = -5 * env * a;
    lean = 2.5 * w * env * a;
    dy = -8 * env * a;
    cap = 1.8 * Math.sin(tau * u * 3 - 0.5) * env * a;
    face = u > 0.72 && u < 0.82 ? 'v3' : 'v1';
  }
  if (preset === 'celebrate') {
    const ph = (u * 2) % 1;
    const jump = ph >= 0.16 && ph < 0.76 ? Math.sin((Math.PI * (ph - 0.16)) / 0.6) : 0;
    const crouch = ph < 0.16 ? Math.sin((Math.PI * ph) / 0.16) : ph >= 0.76 ? Math.sin((Math.PI * (ph - 0.76)) / 0.24) : 0;
    fit = 1 - 0.12 * Math.min(1, a);
    dy = -68 * jump * a;
    sc = 1 + 0.035 * jump * a - 0.085 * crouch * a;
    sx = 1 + 0.055 * crouch * a;
    arm = (-17 * jump + 6 * crouch) * a;
    head = -3.5 * jump * a;
    cap = 3 * Math.sin(tau * u * 2 - 0.5) * a;
    tail = 5 * s * a;
    face = jump > 0.15 ? 'v3' : 'v1';
  }
  if (preset === 'speaking') {
    face = Math.sin(tau * u * 5) > 0.05 ? 'v1' : 'v2';
    head = 1.6 * s * a;
    dy = -1.3 * Math.sin(tau * u * 2) * a;
  }
  if (preset === 'laugh') {
    const env = Math.sin(Math.PI * u) ** 0.65;
    const beat = Math.sin(tau * u * 5);
    face = beat > -0.42 ? 'v3' : 'v4';
    dy = -20 * Math.max(0, beat) * env * a;
    dx = 4 * beat * env * a;
    sc = 1 - 0.045 * Math.max(0, -beat) * env * a;
    head = 5.5 * beat * env * a;
    lean = 3 * beat * env * a;
    arm = 9 * beat * env * a;
    rest = -3 * beat * env * a;
  }
  if (preset === 'walk') {
    const stride = Math.sin(tau * u);
    dy = -13 * Math.abs(stride) * a;
    dx = 12 * Math.cos(tau * u) * a;
    lean = 3.6 * stride * a;
    footR = 15 * stride * a;
    footL = -15 * stride * a;
    footRY = -17 * Math.max(0, stride) * a;
    footLY = -17 * Math.max(0, -stride) * a;
    footRX = 7 * stride * a;
    footLX = 7 * stride * a;
    arm = 13 * stride * a - 5 * a;
    rest = -6 * stride * a;
    tail = 4 * stride * a;
    head = -3 * stride * a;
    face = 'v2';
  }
  if (preset === 'think') {
    const ease = (x: number) => {
      x = clamp(x, 0, 1);
      return x * x * (3 - 2 * x);
    };
    const pose = ease(u / 0.22) * ease((1 - u) / 0.19);
    head = 11 * pose * a;
    lean = -2.5 * pose * a;
    cap = 1.3 * s * pose * a;
    arm = -7 * pose * a;
    rest = 4 * pose * a;
    face = u > 0.58 && u < 0.64 ? 'v4' : 'v2';
  }
  if (RECOMMENDED_POSE[preset] === 'relaxed') {
    arm = 0;
    if (preset === 'walk') rest = -10 * Math.sin(tau * u) * a;
  }
  const root = newMatrix().translate(300 + dx, 580 + dy).rotate(lean).scale(fit * sx, fit * sc).translate(-300, -580);
  return {
    root,
    angles: { tete: head, bd: arm, bg: rest, qcasquette: cap, bandeau: band, queue: tail, pd: footR, pg: footL },
    x: { pd: footRX, pg: footLX },
    y: { pd: footRY, pg: footLY },
    face,
  };
}

/** The studio's `matrixLocal` for an unedited rig entry (dx = dy = angle = 0). */
function local(px: number, py: number, angle: number, x: number, y: number): MatOps {
  return newMatrix().translate(x, y).translate(px, py).rotate(angle).translate(-px, -py);
}

/** Every layer's matrix, resolved through its parent exactly as the studio's `draw()` does. */
export function layerMatrices(m: Motion): Record<LayerId, MatOps> {
  const out = {} as Record<LayerId, MatOps>;
  const byId = Object.fromEntries(DEFINITIONS.map((d) => [d[0], d])) as Record<LayerId, (typeof DEFINITIONS)[number]>;
  const resolve = (id: LayerId): MatOps => {
    const done = out[id];
    if (done) return done;
    const [, parent, px, py] = byId[id];
    const pm = parent === 'root' ? m.root : resolve(parent);
    return (out[id] = pm.multiply(local(px, py, m.angles[id] ?? 0, m.x[id] ?? 0, m.y[id] ?? 0)));
  };
  for (const id of ORDER) resolve(id);
  return out;
}

/** Split feet (split torso plus both feet) only for Walk; the intact torso otherwise. */
export function layerActive(preset: Preset, id: LayerId): boolean {
  return preset === 'walk' ? id !== 'ventre2' : !['ventre', 'pd', 'pg'].includes(id);
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing. `base` maps the studio's 600 × 617 coordinates onto the target canvas (scale and padding offset).

/** The subset of CanvasRenderingContext2D the rig uses (so tests can record the calls). */
export type Ctx = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'setTransform' | 'drawImage' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'clip' | 'stroke'
  | 'fill' | 'arc' | 'ellipse' | 'fillText' | 'translate' | 'rotate'
> & {
  globalAlpha: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
};
export type Images = Record<ImageId, CanvasImageSource>;

const setT = (ctx: Ctx, m: Mat) => ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);

/** The studio's `drawRelaxedArm`: the relaxed right arm sampled from the finished fullbod2, clipped. */
function drawRelaxedArm(ctx: Ctx, images: Images) {
  ctx.beginPath();
  ctx.moveTo(90, 267);
  ctx.lineTo(215, 267);
  ctx.lineTo(215, 432);
  ctx.lineTo(85, 432);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(images.fullbod2, 0, 0);
}

/** One frame of the rig (the studio's `draw()` with its view on the live rig, no pivot overlay). */
export function drawRig(ctx: Ctx, images: Images, preset: Preset, t: number, base: Mat | null = null) {
  const m = motion(preset, t);
  const mats = layerMatrices(m);
  for (const id of ORDER) {
    if (!layerActive(preset, id)) continue;
    ctx.save();
    setT(ctx, base ? newMatrix().multiply(base).multiply(mats[id]) : mats[id]);
    if (id === 'bd' && RECOMMENDED_POSE[preset] === 'relaxed') drawRelaxedArm(ctx, images);
    else ctx.drawImage(images[id === 'face' ? m.face : id], 0, 0);
    ctx.restore();
  }
  drawEffects(ctx, preset, t, base);
}

/** The studio's `drawEffects()`: independent canvas accents, never modified artist assets. */
export function drawEffects(ctx: Ctx, preset: Preset, t: number, base: Mat | null = null) {
  const u = phase(preset, t);
  ctx.save();
  setT(ctx, base ?? IDENTITY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const a = 1;
  const fade = Math.min(1, u * 12, (1 - u) * 12) * a;
  ctx.globalAlpha = fade;
  const line = (x: number, y: number, x2: number, y2: number, color = '#5d8c44', w = 5) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const star = (x: number, y: number, r: number) => {
    line(x - r, y, x + r, y, '#dca53b', 4);
    line(x, y - r, x, y + r, '#dca53b', 4);
  };
  if (preset === 'greeting') {
    const pulse = 0.45 + 0.55 * Math.abs(Math.cos(tau * u * 3));
    ctx.globalAlpha = fade * pulse;
    line(37, 115, 20, 102);
    line(42, 91, 33, 67);
    line(60, 77, 62, 57);
  }
  if (preset === 'celebrate') {
    const ph = (u * 2) % 1;
    const jump = ph >= 0.16 && ph < 0.76 ? Math.sin((Math.PI * (ph - 0.16)) / 0.6) : 0;
    ctx.globalAlpha = fade * jump;
    star(95, 70, 12);
    star(500, 105, 15);
    star(535, 240, 9);
    line(58, 270, 43, 250, '#dca53b');
    line(523, 65, 536, 51, '#74a647');
  }
  if (preset === 'laugh') {
    ctx.globalAlpha = fade * (0.5 + 0.5 * Math.max(0, Math.sin(tau * u * 5)));
    ctx.fillStyle = '#9a6521';
    ctx.font = '900 31px system-ui';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(485, 95);
    ctx.rotate(0.15);
    ctx.fillText('HA!', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(75, 63);
    ctx.rotate(-0.17);
    ctx.font = '900 24px system-ui';
    ctx.fillText('HA', 0, 0);
    ctx.restore();
  }
  if (preset === 'think') {
    const show = clamp((u - 0.12) * 5, 0, 1) * clamp((1 - u) * 8, 0, 1) * a;
    ctx.globalAlpha = show;
    ctx.fillStyle = '#fffef6';
    ctx.strokeStyle = '#54774b';
    ctx.lineWidth = 3.5;
    for (const [x, y, r] of [[445, 144, 6], [459, 123, 9]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(507, 75, 71, 39, 0, 0, tau);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = show * (0.38 + 0.62 * (0.5 + 0.5 * Math.sin(tau * u * 2 - i * 1.2)));
      ctx.fillStyle = '#54774b';
      ctx.beginPath();
      ctx.arc(483 + i * 24, 75, 5, 0, tau);
      ctx.fill();
    }
  }
  if (preset === 'walk') {
    ctx.globalAlpha = 0.45 * a;
    const v = Math.sin(tau * u);
    const x = v > 0 ? 200 : 385;
    line(x - 28, 599, x - 13, 599, '#71905e', 4);
    line(x - 42, 590, x - 31, 590, '#71905e', 3);
  }
  ctx.restore();
}
