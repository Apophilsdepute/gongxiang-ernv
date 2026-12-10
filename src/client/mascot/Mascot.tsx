// VI-3A (AUTH-VI-3A; VI_3_T0.md §3): the reusable 青助助 mascot. It draws the studio rig (rig.ts) on a Canvas 2D,
// or shows an unchanged artist original. Decorative only: aria-hidden, never focusable, no pointer events, no
// application or identity state, nothing persisted, no request beyond the bundled local images.
//
// - Assets: the 18 artist WebPs, bundled by Vite, decoded once and shared by every instance.
// - Until they have decoded, and under reduced motion, on any error and for `animation="static"`, the original
//   static illustration is shown instead (fullbod2 relaxed, full_body raised): rendering is never delayed or blank.
// - One requestAnimationFrame loop per animated instance, stopped when the document is hidden, when the mascot is
//   offscreen and on unmount. Frame time lives in refs: there is no per-frame state update.
// - At most one animated mascot per screen: the first mounted instance animates; later ones render static.
import { useEffect, useRef, useState } from 'preact/hooks';
import bandeau from '../assets/mascot/tortue_bandeau.webp';
import bd from '../assets/mascot/tortue_bd.webp';
import bg from '../assets/mascot/tortue_bg.webp';
import fullBody from '../assets/mascot/tortue_full_body.webp';
import fullbod2 from '../assets/mascot/tortue_fullbod2.webp';
import pd from '../assets/mascot/tortue_pd.webp';
import pg from '../assets/mascot/tortue_pg.webp';
import qcasquette from '../assets/mascot/tortue_qcasquette.webp';
import queue from '../assets/mascot/tortue_queue.webp';
import sac from '../assets/mascot/tortue_sac.webp';
import shell from '../assets/mascot/tortue_shell.webp';
import tete from '../assets/mascot/tortue_tete.webp';
import v1 from '../assets/mascot/tortue_v1.webp';
import v2 from '../assets/mascot/tortue_v2.webp';
import v3 from '../assets/mascot/tortue_v3.webp';
import v4 from '../assets/mascot/tortue_v4.webp';
import ventre from '../assets/mascot/tortue_ventre.webp';
import ventre2 from '../assets/mascot/tortue_ventre2.webp';
import { COSMETIC_ART, OVERLAYS, OVERLAY_ORDER } from '../cosmetics.ts';
import { H, IMAGE_IDS, PRESETS, RECOMMENDED_POSE, STATIC_IMAGE, W, drawRig, layerMatrices, motion, newMatrix, type Animation, type ImageId, type Images, type Pose } from './rig.ts';

export const MASCOT_URLS: Record<ImageId, string> = {
  shell, queue, bd, pd, pg, ventre, ventre2, bg, sac, bandeau, qcasquette, tete, v1, v2, v3, v4,
  full_body: fullBody, fullbod2,
};

/**
 * The drawing surface extends PAD studio units beyond each side of the 600 × 617 box: the full motion, measured
 * unclipped, spans x −4…579 and y 16…600 (Greeting's wave reaches 4 units left of the studio canvas, which clips
 * it). Vertically every animation stays inside the box. The box itself keeps the fixed 600:617 aspect.
 */
export const PAD_X = 12;
const SURFACE_W = W + 2 * PAD_X;

// ---- shared image cache (one decode per page) ---------------------------------------------------------------------
let imagesPromise: Promise<Images> | null = null;
function loadImages(): Promise<Images> {
  if (!imagesPromise) {
    imagesPromise = Promise.all(
      IMAGE_IDS.map(async (id) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = MASCOT_URLS[id];
        await img.decode();
        if (img.naturalWidth !== W || img.naturalHeight !== H) throw new Error('mascot asset size');
        return [id, img] as const;
      }),
    ).then((pairs) => Object.fromEntries(pairs) as Images);
    // A failure is not retried for this page: every instance falls back to the static original.
    imagesPromise.catch(() => {});
  }
  return imagesPromise;
}

// ---- AUTH-DEMO-FINAL-POLISH: worn accessories (separate pictures drawn over the rig; the artist's layers unchanged) --
const accessoryCache = new Map<string, Promise<HTMLImageElement>>();
function loadAccessory(url: string): Promise<HTMLImageElement> {
  let p = accessoryCache.get(url);
  if (!p) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    p = img.decode().then(() => img);
    p.catch(() => accessoryCache.delete(url));
    accessoryCache.set(url, p);
  }
  return p;
}
/** The worn items that can be drawn on the character, back to front (see cosmetics.ts). */
export const overlayItems = (items: readonly string[] | undefined) => OVERLAY_ORDER.filter((i) => items?.includes(i));

// ---- one animated mascot per screen -------------------------------------------------------------------------------
// The owner is held only while its element is in the document, so an instance removed before its cleanup ran can
// never keep the slot.
let animatedOwner: { id: symbol; el: Element } | null = null;

const reduceQuery = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);

export type MascotProps = {
  /** One of the eight approved animations, or `static` for the artist's original illustration. */
  animation: Animation | 'static';
  /** `loop` (default) or `once`: one cycle, then the static relaxed original (T0 §4). */
  mode?: 'loop' | 'once';
  /** For `animation="static"` only: which original (default relaxed). Animations use the studio's own pose. */
  pose?: Pose;
  /** Rendered width of the 600:617 box in CSS pixels (it never exceeds its container). */
  size: number;
  /** Default true: obey the one-animated-mascot-per-screen rule. */
  exclusive?: boolean;
  class?: string;
  /** AUTH-DEMO-FINAL-POLISH: worn items to draw on the character (only the overlayable ones are drawn). */
  accessories?: readonly string[];
};

type Phase = 'loading' | 'playing' | 'paused' | 'static' | 'done' | 'fallback' | 'reduced';

export function Mascot({ animation, mode = 'loop', pose, size, exclusive = true, class: cls, accessories }: MascotProps) {
  const worn = overlayItems(accessories);
  const wornKey = worn.join(',');
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>(animation === 'static' ? 'static' : 'loading');
  const [reduced, setReduced] = useState(() => reduceQuery()?.matches ?? false);

  useEffect(() => {
    const q = reduceQuery();
    if (!q) return;
    const on = () => setReduced(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (animation === 'static') return setPhase('static');
    if (reduced) return setPhase('reduced');
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!root || !canvas || !ctx) return setPhase('fallback');
    if (!root.isConnected) return;

    const me = Symbol('mascot');
    if (exclusive) {
      if (animatedOwner && animatedOwner.el.isConnected) return setPhase('static');
      animatedOwner = { id: me, el: root };
    }
    setPhase('loading');
    const dur = PRESETS[animation];
    let disposed = false;
    let images: Images | null = null;
    let extras: { item: string; img: HTMLImageElement }[] = [];
    let raf = 0;
    let prev = 0;
    let t = 0;
    let onScreen = true;
    let current: Phase = 'loading';
    const set = (p: Phase) => {
      if (current !== p && !disposed) setPhase((current = p));
    };

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth || (size * SURFACE_W) / W;
      const w = Math.max(1, Math.round(cssW * dpr));
      const h = Math.max(1, Math.round((w * H) / SURFACE_W));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    // Preact 11 runs a removed component's effect cleanup after paint, so a frame or a resize callback can still
    // arrive once the element has left the document: a detached canvas is never drawn and the loop ends there.
    const paint = () => {
      if (!images || !canvas.isConnected) return;
      fit();
      const k = canvas.width / SURFACE_W;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const base = newMatrix().scale(k, k).translate(PAD_X, 0);
      drawRig(ctx, images, animation, t, base);
      if (extras.length) {
        const m = motion(animation, t);
        const mats = layerMatrices(m);
        for (const { item, img } of extras) {
          const o = OVERLAYS[item]!;
          const lm = o.layer === 'bg' ? mats.bg : m.root;
          const mm = newMatrix().multiply(base).multiply(lm);
          ctx.save();
          ctx.setTransform(mm.a, mm.b, mm.c, mm.d, mm.e, mm.f);
          ctx.drawImage(img, o.x - o.ax * o.size, o.y - o.ay * o.size, o.size, o.size);
          ctx.restore();
        }
      }
    };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !images || !canvas.isConnected) return;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
      prev = now;
      if (mode === 'once' && t + dt >= dur) {
        set('done');
        return;
      }
      t = (t + dt) % dur;
      paint();
      raf = requestAnimationFrame(frame);
    };
    const shouldRun = () => !disposed && images !== null && current !== 'done' && onScreen && !document.hidden;
    const sync = () => {
      if (shouldRun()) {
        if (!raf) {
          prev = 0;
          set('playing');
          raf = requestAnimationFrame(frame);
        }
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        if (current === 'playing') set('paused');
      } else if (current === 'playing') set('paused');
    };

    const io =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            const e = entries[entries.length - 1];
            if (e) onScreen = e.isIntersecting;
            sync();
          })
        : null;
    io?.observe(root);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => current !== 'done' && paint()) : null;
    ro?.observe(canvas);
    document.addEventListener('visibilitychange', sync);

    const wanted = wornKey ? wornKey.split(',') : [];
    Promise.all([loadImages(), Promise.all(wanted.map((item) => loadAccessory(COSMETIC_ART[item]!).then((img) => ({ item, img }))))]).then(
      ([imgs, acc]) => {
        if (disposed) return;
        images = imgs;
        extras = acc;
        paint();
        set('paused');
        sync();
      },
      () => set('fallback'),
    );

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      if (animatedOwner?.id === me) animatedOwner = null;
    };
  }, [animation, mode, reduced, exclusive, size, wornKey]);

  const showCanvas = phase === 'playing' || phase === 'paused';
  const staticPose: Pose =
    animation === 'static' ? (pose ?? 'relaxed') : phase === 'done' ? 'relaxed' : RECOMMENDED_POSE[animation];
  return (
    <span
      ref={rootRef}
      class={cls ? `mascot ${cls}` : 'mascot'}
      style={{ width: `${size}px` }}
      aria-hidden="true"
      data-testid="mascot"
      data-animation={animation}
      data-state={phase}
      data-accessories={wornKey}
    >
      {animation !== 'static' && <canvas ref={canvasRef} class="mascot-canvas" hidden={!showCanvas} />}
      {!showCanvas && <img class="mascot-static" src={MASCOT_URLS[STATIC_IMAGE[staticPose]]} alt="" width={W} height={H} draggable={false} />}
      {/* The static original: the worn accessories at their rest position (the relaxed pose only, where they were
          calibrated; the raised arm does not hold the flower). */}
      {!showCanvas &&
        staticPose === 'relaxed' &&
        worn.map((item) => {
          const o = OVERLAYS[item]!;
          return (
            <img
              key={item}
              class="mascot-accessory"
              data-testid="mascot-accessory"
              data-item={item}
              src={COSMETIC_ART[item]}
              alt=""
              draggable={false}
              style={{ left: `${((o.x - o.ax * o.size) / W) * 100}%`, top: `${((o.y - o.ay * o.size) / H) * 100}%`, width: `${(o.size / W) * 100}%` }}
            />
          );
        })}
    </span>
  );
}
