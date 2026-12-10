// M09 Batch 1 T1 (AUTH-M09-B1; M09_PLAN.md §C.2a; OD-M9-4, OD-M9-5, OD-M9-41, OD-M9-42; final clarification 3):
// the built-in catalogue of ORIGINAL SYNTHETIC SVG illustrations. No uploads, no URLs, no external fetches,
// no photographs. The database holds only the immutable identity facts (id, kind, depicts_identifiable and the
// depicted fictional recipients); the renderable variant (mime, source, licence class, provenance and the
// depiction note) and the bilingual titles live here, server-side only.
import type { MediaKind } from './media-auth.ts';

export const MEDIA_MIME_TYPES = ['image/svg+xml', 'image/jpeg', 'image/webp'] as const;
export type MediaMime = (typeof MEDIA_MIME_TYPES)[number];
export const LICENCE_CLASSES = ['synthetic_original', 'approved_asset_bank'] as const;
export type LicenceClass = (typeof LICENCE_CLASSES)[number];
/** A bundled variant larger than this is refused (§C.2a). */
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;
export const SYNTHETIC_LABEL = { zh: '虚构示意图', en: 'Fictional illustration' } as const;
export const VIDEO_LABEL = { zh: '模拟视频 · 无真实播放', en: 'Simulated video · no playback' } as const;

/**
 * VI-4 (owner-authorized media-format change): a bundled server-only raster file under src/server/media-assets/,
 * pinned by its SHA-256 and size. It is never part of the client bundle and is served only by the authorized
 * media route, after the same live authorization as an SVG.
 */
export type RasterFile = { file: string; sha256: string; bytes: number };
export type MediaVariant = {
  mime: MediaMime;
  /** M09: an inline synthetic SVG string. VI-4: or a bundled server-only raster file. */
  source: { inline_svg: string } | RasterFile;
  licence_class: LicenceClass;
  provenance_ref: string;
  /** The depicted activity or scene; a replacement must keep it substantively equivalent. */
  depiction_note: string;
};
export type CatalogEntry = {
  id: string;
  kind: MediaKind;
  depicts_identifiable: 0 | 1;
  /** Fictional recipient ids depicted as the identifiable subject (empty when depicts_identifiable = 0). */
  subjects: readonly string[];
  title: { zh: string; en: string };
  variant: MediaVariant;
};

/** A small, static, script-free SVG: a background, a few shapes and the 虚构示意图 label. */
function svg(bg: string, shapes: string, caption: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200" role="img">` +
    `<rect width="320" height="200" fill="${bg}"/>${shapes}` +
    `<rect x="0" y="168" width="320" height="32" fill="#00000066"/>` +
    `<text x="10" y="189" font-size="14" fill="#ffffff">${caption} · ${SYNTHETIC_LABEL.zh}</text></svg>`
  );
}
const person = (x: number, color: string) =>
  `<circle cx="${x}" cy="70" r="18" fill="#f2c9a0"/><rect x="${x - 20}" y="90" width="40" height="55" rx="10" fill="${color}"/>`;
const variant = (inline: string, note: string): MediaVariant => ({
  mime: 'image/svg+xml',
  source: { inline_svg: inline },
  licence_class: 'synthetic_original',
  provenance_ref: 'm09-synthetic-original',
  depiction_note: note,
});

/** VI-4: an approved fictional photograph from the private asset bank; the depiction note stays the SVG's. */
const photo = (prev: MediaVariant, file: string, sha256: string, bytes: number, provenance: string): MediaVariant => ({
  mime: 'image/webp',
  source: { file, sha256, bytes },
  licence_class: 'approved_asset_bank',
  provenance_ref: provenance,
  depiction_note: prev.depiction_note,
});

/** The M09 catalogue. Ids are stable: authorizations, posts and takedowns bind to them. */
/** The M09 SVG catalogue (kept as the fallback and as the reference for every replacement check). */
export const SVG_CATALOG: readonly CatalogEntry[] = [
  {
    id: 'ma-1a2b3c4d5e6f7081',
    kind: 'photo',
    depicts_identifiable: 1,
    subjects: ['r-wang'],
    title: { zh: '王阿姨在公园散步（虚构）', en: 'Auntie Wang walking in the park (fictional)' },
    variant: variant(svg('#cfe8c4', `<circle cx="260" cy="50" r="22" fill="#ffd966"/>${person(120, '#d9534f')}<rect x="200" y="100" width="12" height="60" fill="#7a5230"/><circle cx="206" cy="90" r="28" fill="#5c9e48"/>`, '公园散步'), 'park walk; r-wang as the identifiable subject'),
  },
  {
    id: 'ma-2b3c4d5e6f708192',
    kind: 'photo',
    depicts_identifiable: 1,
    subjects: ['r-wang'],
    title: { zh: '王阿姨的麻将桌（虚构）', en: "Auntie Wang's mahjong table (fictional)" },
    variant: variant(svg('#f5e6c8', `<rect x="70" y="100" width="180" height="60" fill="#2f7d4a"/>${person(110, '#d9534f')}<rect x="150" y="110" width="14" height="20" fill="#ffffff"/><rect x="170" y="110" width="14" height="20" fill="#ffffff"/>`, '麻将交流'), 'mahjong table; r-wang as the identifiable subject'),
  },
  {
    id: 'ma-3c4d5e6f708192a3',
    kind: 'photo',
    depicts_identifiable: 1,
    subjects: ['r-li'],
    title: { zh: '李奶奶的茶桌（虚构）', en: "Grandma Li's tea table (fictional)" },
    variant: variant(svg('#efe2d0', `${person(100, '#6b8fbf')}<rect x="150" y="120" width="120" height="12" fill="#8b5a2b"/><circle cx="190" cy="112" r="10" fill="#ffffff"/><circle cx="230" cy="112" r="10" fill="#ffffff"/>`, '一起喝茶'), 'tea table; r-li as the identifiable subject'),
  },
  {
    id: 'ma-4d5e6f708192a3b4',
    kind: 'photo',
    depicts_identifiable: 1,
    subjects: ['r-li'],
    title: { zh: '李奶奶在小花园（虚构）', en: 'Grandma Li in the small garden (fictional)' },
    variant: variant(svg('#dff0d8', `${person(90, '#6b8fbf')}<circle cx="190" cy="130" r="14" fill="#e06666"/><circle cx="230" cy="125" r="14" fill="#f6b26b"/><circle cx="270" cy="132" r="14" fill="#c27ba0"/>`, '小花园'), 'small garden; r-li as the identifiable subject'),
  },
  {
    id: 'ma-5e6f708192a3b4c5',
    kind: 'photo',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '湖边风景（虚构）', en: 'Lakeside scenery (fictional)' },
    variant: variant(svg('#bfe3f2', `<rect x="0" y="110" width="320" height="58" fill="#5b9bd5"/><polygon points="40,110 110,40 180,110" fill="#7f9f6f"/><polygon points="140,110 220,55 300,110" fill="#93b783"/>`, '湖边风景'), 'lakeside scenery; no person'),
  },
  {
    id: 'ma-6f708192a3b4c5d6',
    kind: 'photo',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '烹饪课的菜品（虚构）', en: 'Dishes from the cooking class (fictional)' },
    variant: variant(svg('#fbeee0', `<ellipse cx="110" cy="115" rx="60" ry="22" fill="#ffffff"/><circle cx="110" cy="108" r="22" fill="#e69138"/><ellipse cx="230" cy="115" rx="60" ry="22" fill="#ffffff"/><circle cx="230" cy="108" r="22" fill="#6aa84f"/>`, '烹饪课'), 'cooking-class dishes; no person'),
  },
  {
    id: 'ma-708192a3b4c5d6e7',
    kind: 'photo',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '秋天的银杏叶（虚构）', en: 'Autumn ginkgo leaves (fictional)' },
    variant: variant(svg('#fff2cc', `<circle cx="90" cy="90" r="30" fill="#f1c232"/><circle cx="170" cy="70" r="26" fill="#e69138"/><circle cx="240" cy="110" r="32" fill="#f1c232"/>`, '银杏叶'), 'autumn leaves; no person'),
  },
  {
    id: 'ma-8192a3b4c5d6e7f8',
    kind: 'photo',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '社区活动中心的书法桌（虚构）', en: 'Calligraphy table at the community centre (fictional)' },
    variant: variant(svg('#ece5d8', `<rect x="50" y="100" width="220" height="50" fill="#8b5a2b"/><rect x="90" y="70" width="140" height="30" fill="#ffffff"/><rect x="120" y="78" width="80" height="4" fill="#000000"/>`, '书法交流'), 'calligraphy table; no person'),
  },
  {
    id: 'ma-92a3b4c5d6e7f809',
    kind: 'video',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '广场舞海报（模拟视频，虚构）', en: 'Square-dance poster (simulated video, fictional)' },
    variant: variant(svg('#d9d2e9', `<polygon points="140,70 140,130 190,100" fill="#674ea7"/><circle cx="160" cy="100" r="45" fill="none" stroke="#674ea7" stroke-width="6"/>`, '模拟视频'), 'square-dance poster; no person'),
  },
  {
    id: 'ma-a3b4c5d6e7f8091a',
    kind: 'video',
    depicts_identifiable: 1,
    subjects: ['r-wang'],
    title: { zh: '王阿姨打太极（模拟视频，虚构）', en: 'Auntie Wang doing tai chi (simulated video, fictional)' },
    variant: variant(svg('#d0e0e3', `${person(160, '#d9534f')}<polygon points="250,80 250,120 285,100" fill="#45818e"/>`, '模拟视频'), 'tai chi poster; r-wang as the identifiable subject'),
  },
];

/**
 * VI-4: the photographs that replace an SVG under the same id (final clarification 3: same kind, identifiability,
 * depicted recipients and depiction). Ids without an approved photograph keep their SVG (fallback).
 */
const PHOTOS: Readonly<Record<string, readonly [file: string, sha256: string, bytes: number, provenance: string]>> = {
  'ma-1a2b3c4d5e6f7081': ['wang-park.webp', '94a08646ff5ec9c19d0637a4168b2a079cbec56be804d84958df0312f4e3ba61', 49472, 'qzz-photo-bank-v1:catalog/wang_park.webp'],
  'ma-2b3c4d5e6f708192': ['wang-mahjong.webp', 'c731d694e1652fbcf76e8cea71ef2cd61de9ef3730c6b202c923b3469ab6d7a5', 44396, 'qzz-photo-bank-v1:catalog/wang_mahjong.webp'],
  'ma-3c4d5e6f708192a3': ['li-tea.webp', 'e3bbc7dc31634fe4dced61ecbc98871f65c9d2150f3b00d8b290dcfe18cdc176', 34884, 'qzz-photo-bank-v1:catalog/li_tea.webp'],
  'ma-4d5e6f708192a3b4': ['li-garden.webp', '86d89a9c893b171cb9d825ccd159407273ed130ba5bece5858689f6f98948296', 62702, 'qzz-photo-bank-v1:catalog/li_garden.webp'],
  'ma-5e6f708192a3b4c5': ['lake.webp', 'a341d32ee0121d3ebac4be1567f08e8c376e2066737105df77b04a4201758033', 37838, 'qzz-photo-bank-v2:catalog/lake.webp'],
  'ma-a3b4c5d6e7f8091a': ['wang-taichi-poster.webp', '9135264d9c35d1d866eb37a83dbcfd39feb09e99691adb3eb3ff9735b501059c', 52036, 'qzz-photo-bank-v1:catalog/wang_taichi_poster.webp'],
};

/**
 * AUTH-DEMO-FINAL-POLISH, final release authorization: photographs registered under their OWN new id (not a
 * swap). Their depiction differs from every SVG, so final clarification 3 forbids reusing an existing id; each
 * is a fresh catalogue asset with its own accurate depiction note. None depicts a dataset recipient.
 */
export const PHOTO_ORIGINALS: readonly CatalogEntry[] = [
  {
    id: 'ma-b4c5d6e7f8091a2b',
    kind: 'photo',
    depicts_identifiable: 0,
    subjects: [],
    title: { zh: '社区烹饪课（AI生成，人物均为虚构）', en: 'Community cooking class (AI-generated; all people fictional)' },
    variant: {
      mime: 'image/webp',
      source: { file: 'cooking-class.webp', sha256: '6f6495431837631d201dfb5f3296c1ad29b752e0b63e49de8bc7399a1355f1b9', bytes: 89344 },
      licence_class: 'approved_asset_bank',
      provenance_ref: 'qzz-ai-pack-v1:photo-cooking-class.png',
      depiction_note:
        'community cooking class: two AI-generated fictional people (an older woman and an older man) each hold a home-style dish, ' +
        'other AI-generated fictional people in the background; no real person and no dataset recipient',
    },
  },
];

/** The catalogue as served: the M09 SVG entries (with approved photographs swapped in under the same ids), then the photo originals. */
export const MEDIA_CATALOG: readonly CatalogEntry[] = [
  ...SVG_CATALOG.map((e) => {
    const p = PHOTOS[e.id];
    return p ? { ...e, variant: photo(e.variant, ...p) } : e;
  }),
  ...PHOTO_ORIGINALS,
];

/** The ids whose served variant is a photograph (the client labels those as AI-generated). */
export const PHOTO_ASSET_IDS: readonly string[] = MEDIA_CATALOG.filter((e) => 'file' in e.variant.source).map((e) => e.id);

const FORBIDDEN_MARKUP = [/<script/i, /\son[a-z]+\s*=/i, /href\s*=/i, /<foreignobject/i, /<image/i, /url\s*\(/i, /@import/i, /javascript:/i];

/**
 * Catalogue consistency (N110 and the SVG-safety unit tests): unique well-formed ids; kind, identifiability
 * and subjects agree; closed MIME and licence lists; no external reference (no `http` outside the SVG
 * namespace declaration), no script, event handler, link, embedded image or CSS import; at most 2 MB.
 */
export function catalogProblems(catalog: readonly CatalogEntry[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const e of catalog) {
    if (!/^ma-[0-9a-f]{16}$/.test(e.id)) problems.push(`${e.id}: malformed id`);
    if (seen.has(e.id)) problems.push(`${e.id}: duplicate id`);
    seen.add(e.id);
    if ((e.depicts_identifiable === 1) !== (e.subjects.length > 0)) problems.push(`${e.id}: identifiability and subjects disagree`);
    if (new Set(e.subjects).size !== e.subjects.length) problems.push(`${e.id}: duplicate subject`);
    const v = e.variant;
    if (!(MEDIA_MIME_TYPES as readonly string[]).includes(v.mime)) problems.push(`${e.id}: mime not allowed`);
    if (!(LICENCE_CLASSES as readonly string[]).includes(v.licence_class)) problems.push(`${e.id}: licence class not allowed`);
    if (v.provenance_ref.length === 0 || v.depiction_note.length === 0) problems.push(`${e.id}: missing provenance or depiction note`);
    const src = v.source;
    if ('file' in src) {
      // VI-4: a pinned server-only WebP photograph from the approved asset bank.
      if (v.mime !== 'image/webp' || v.licence_class !== 'approved_asset_bank') problems.push(`${e.id}: raster must be an approved-bank webp`);
      if (!/^[a-z0-9-]+\.webp$/.test(src.file) || !/^[0-9a-f]{64}$/.test(src.sha256)) problems.push(`${e.id}: malformed raster reference`);
      if (!Number.isInteger(src.bytes) || src.bytes <= 0 || src.bytes > MEDIA_MAX_BYTES) problems.push(`${e.id}: raster size out of range`);
    }
    const body = 'inline_svg' in src ? src.inline_svg : '';
    if ('inline_svg' in src && v.mime !== 'image/svg+xml') problems.push(`${e.id}: inline source must be svg`);
    if (v.mime === 'image/svg+xml') {
      if (!body.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push(`${e.id}: not an inline svg`);
      const rest = body.replace('xmlns="http://www.w3.org/2000/svg"', '');
      if (/https?:|\/\//i.test(rest)) problems.push(`${e.id}: external reference`);
      if (FORBIDDEN_MARKUP.some((re) => re.test(body))) problems.push(`${e.id}: forbidden markup`);
    }
    if (Buffer.byteLength(body, 'utf8') > MEDIA_MAX_BYTES) problems.push(`${e.id}: larger than 2 MB`);
    if (!e.title.zh.includes('虚构') || !/fictional/i.test(e.title.en)) problems.push(`${e.id}: title not labelled fictional`);
  }
  return problems;
}

/**
 * Final clarification 3: a variant swap under an existing id is permitted only when the kind, the
 * identifiability, the depicted-recipient set and the depiction are all preserved. Returns the violations.
 */
export function replacementProblems(current: CatalogEntry, next: CatalogEntry): string[] {
  const problems: string[] = [];
  if (next.id !== current.id) problems.push('id changed');
  if (next.kind !== current.kind) problems.push('kind changed');
  if (next.depicts_identifiable !== current.depicts_identifiable) problems.push('identifiability changed');
  if ([...next.subjects].sort().join(',') !== [...current.subjects].sort().join(',')) problems.push('depicted recipients changed');
  if (next.variant.depiction_note !== current.variant.depiction_note) problems.push('depiction changed: a new asset id and a fresh authorization are required');
  if (next.variant.provenance_ref.length === 0) problems.push('missing provenance');
  return problems;
}

/** The catalogue as fixture rows (media_assets and media_asset_subjects). */
export function catalogRows(): {
  media_assets: { id: string; kind: MediaKind; depicts_identifiable: 0 | 1 }[];
  media_asset_subjects: { asset_id: string; recipient_id: string }[];
} {
  return {
    media_assets: MEDIA_CATALOG.map((e) => ({ id: e.id, kind: e.kind, depicts_identifiable: e.depicts_identifiable })),
    media_asset_subjects: MEDIA_CATALOG.flatMap((e) => e.subjects.map((recipient_id) => ({ asset_id: e.id, recipient_id }))),
  };
}

export const catalogEntry = (id: string) => MEDIA_CATALOG.find((e) => e.id === id);
