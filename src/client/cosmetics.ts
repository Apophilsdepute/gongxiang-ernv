// AUTH-DEMO-FINAL-POLISH: the owner-supplied AI-generated cosmetic illustrations (assets-source/ai-pack-v1; manifest
// docs/release/ASSET_MANIFEST.md). They are separate pictures, never edits of the artist's mascot.
//
// Only two items can be shown ON the mascot without covering the artist's design: the flower (held in the relaxed
// fist, following the `bg` arm layer) and the level-5 medal (on the strap below the bandana, following the body).
// The mascot already wears its own cap, bandana and shell, so the cap, scarf, shell and level-7 hat are shown in
// their wardrobe slot only; the preview says so instead of pretending they are worn by the character.
import cap from './assets/cosmetics/cap.webp';
import flower from './assets/cosmetics/flower.webp';
import lv5Medal from './assets/cosmetics/lv5-medal.webp';
import lv7Hat from './assets/cosmetics/lv7-hat.webp';
import scarf from './assets/cosmetics/scarf.webp';
import shell from './assets/cosmetics/shell.webp';

export const COSMETIC_ART: Record<string, string> = { flower, scarf, cap, shell, lv5_medal: lv5Medal, lv7_hat: lv7Hat };

/** Where an overlayable item sits, in studio units (600 × 617): its size, its anchor inside the picture, the point it
 *  is anchored to and the rig layer whose motion it follows. Calibrated on the relaxed original (fullbod2). */
export type Overlay = { size: number; ax: number; ay: number; x: number; y: number; layer: 'bg' | 'root' };
export const OVERLAYS: Record<string, Overlay> = {
  flower: { size: 120, ax: 0.4, ay: 0.9, x: 400, y: 402, layer: 'bg' },
  lv5_medal: { size: 80, ax: 0.5, ay: 0.1, x: 300, y: 392, layer: 'root' },
};
/** Back to front: the medal sits on the body, the flower in front of it. */
export const OVERLAY_ORDER = ['lv5_medal', 'flower'] as const;

export const cosmeticArt = (item: string | null | undefined): string | null => (item ? (COSMETIC_ART[item] ?? null) : null);
export const isOverlayable = (item: string) => item in OVERLAYS;
