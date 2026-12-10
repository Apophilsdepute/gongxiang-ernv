// VI-4 (owner decisions: unified public identity; photography integration). Approved fictional photographs,
// byte-identical copies from the private asset banks (AI-generated; every rendering is labelled as such):
//   - six activity photographs (photo bank v2), one per order category, shown only as category illustrations;
//   - three small generic portraits (photo bank v1) for personas whose public display name has a suitable one.
// AUTH-DEMO-FINAL-POLISH: three owner-supplied AI-generated fictional portraits (assets-source/ai-pack-v1, manifest
// docs/release/ASSET_MANIFEST.md) for 王阿姨, 李女士 and 李奶奶; one face per character, never reused. 李奶奶 is an
// accountless recipient: no avatar surface renders her today, and no new surface is added for her face. Everyone
// else without a portrait (NPCs, visitors, staff) keeps the tinted initial avatar.
import chat from './assets/photos/activity-chat.webp';
import errand from './assets/photos/activity-errand.webp';
import mahjong from './assets/photos/activity-mahjong.webp';
import parkWalk from './assets/photos/activity-park-walk.webp';
import reading from './assets/photos/activity-reading.webp';
import smartphone from './assets/photos/activity-smartphone.webp';
import liNainai from './assets/portraits/li-nainai.webp';
import liNvshi from './assets/portraits/li-nvshi.webp';
import wangAyi from './assets/portraits/wang-ayi.webp';
import xiaoChen from './assets/portraits/xiao-chen.webp';
import xiaoLin from './assets/portraits/xiao-lin.webp';
import xiaoZhou from './assets/portraits/xiao-zhou.webp';

/** The activity photograph of an order category, by catalogue value. */
export const ACTIVITY_PHOTOS: Readonly<Record<string, string>> = {
  chat,
  mahjong,
  park_walk: parkWalk,
  smartphone,
  reading,
  errand,
};

/**
 * Portraits by the persona's public display name (the one name shown on every surface since VI-4). The keys are
 * data, not interface text, so they are written as escapes (the i18n rule keeps CJK literals out of client code):
 * 小陈, 小周, 小林, 王阿姨, 李女士, 李奶奶.
 */
const PORTRAITS: Readonly<Record<string, string>> = {
  '\u5c0f\u9648': xiaoChen,
  '\u5c0f\u5468': xiaoZhou,
  '\u5c0f\u6797': xiaoLin,
  '\u738b\u963f\u59e8': wangAyi,
  '\u674e\u5973\u58eb': liNvshi,
  '\u674e\u5976\u5976': liNainai,
};
export const portraitOf = (name: string | null | undefined): string | undefined => (name ? PORTRAITS[name] : undefined);

/** Inline style for an initial avatar that carries a portrait (the initial stays in the DOM, hidden by CSS). */
export const portraitStyle = (name: string | null | undefined) => {
  const url = portraitOf(name);
  return url ? { backgroundImage: `url("${url}")` } : initialTint(name);
};

/**
 * AUTH-DEMO-POLISH: an initial avatar (no portrait) gets a soft tint that is stable for the name, so a populated
 * community is easier to tell apart. Colour only: no face, no photograph. Dark text on a light tint (contrast > 7:1).
 */
const TINT_HUES = [150, 200, 28, 265, 340, 95, 185, 48] as const;
export const initialTint = (name: string | null | undefined) => {
  if (!name) return undefined;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  const hue = TINT_HUES[h % TINT_HUES.length]!;
  return { backgroundColor: `hsl(${hue} 52% 90%)`, color: `hsl(${hue} 48% 24%)` };
};
/** The avatar class with the portrait modifier when a portrait exists. */
export const withPortrait = (cls: string, name: string | null | undefined) => (portraitOf(name) ? `${cls} has-portrait` : cls);

/**
 * The media-catalogue ids the server serves as photographs (src/domain/media-catalog.ts PHOTO_ASSET_IDS; a unit
 * test keeps the two lists equal). Their caption says AI-generated; the SVG illustrations keep their label.
 */
export const PHOTO_ASSET_IDS: readonly string[] = [
  'ma-1a2b3c4d5e6f7081',
  'ma-2b3c4d5e6f708192',
  'ma-3c4d5e6f708192a3',
  'ma-4d5e6f708192a3b4',
  'ma-5e6f708192a3b4c5',
  'ma-a3b4c5d6e7f8091a',
  'ma-b4c5d6e7f8091a2b',
];
