// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §3–§6): the pure rewards domain. Code constants versioned by rw_policy.version 1.
// The earning schedule (REWARD-010), the seven levels (REWARD-012), the coupon and placeholder catalogue (OD-R08,
// Q7), the Beijing cap windows (C4) and the request parsers. Nothing here reads the database or the clock.

export const RW_POLICY_VERSION = 1;

// ---- Earning schedule (REWARD-010; §4.1, §4.2) ---------------------------------------------------------------------
export const EARN = {
  first_post: 30,
  post: 10,
  comment: 3,
  week: 20,
  first_settled: 50,
  settled: 20,
} as const;
/** Daily caps per account and Beijing day of `source_at`; the first post counts toward the post cap (C2). */
export const DAILY_CAP = { post: 2, comment: 5 } as const;
/** Milestones on the account's count of eligible settlements; additive (§4.2). */
export const MILESTONES: readonly { n: number; points: number }[] = [
  { n: 5, points: 50 },
  { n: 10, points: 100 },
  { n: 25, points: 250 },
  { n: 50, points: 500 },
];
export const POST_MIN_CHARS = 10;
export const COMMENT_MIN_CHARS = 6;
export const COUPON_VALIDITY_DAYS = 90;

export type SourceKind = 'first_post' | 'post' | 'comment' | 'week' | 'first_settled' | 'settled' | 'milestone' | 'shop_coupon' | 'shop_cosmetic';
/** Stable ordering rank within one reconciliation (§4.3): sources sorted by (source_at, rank, id). */
export const KIND_RANK: Readonly<Record<string, number>> = { post: 0, comment: 1, settled: 2 };

// ---- Levels (REWARD-012) -----------------------------------------------------------------------------------------
export const LEVEL_THRESHOLDS = [0, 500, 1500, 3500, 7500, 15000, 30000] as const;
export const LEVEL_NAMES: readonly { zh: string; en: string }[] = [
  { zh: '初遇助助', en: 'New Friend' },
  { zh: '社区探索家', en: 'Community Explorer' },
  { zh: '活力伙伴', en: 'Active Friend' },
  { zh: '温暖同行者', en: 'Warm-hearted Friend' },
  { zh: '跨代连接者', en: 'Generation Connector' },
  { zh: '社区之星', en: 'Community Star' },
  { zh: '助助传奇', en: 'Zhuzhu Legend' },
];
/** The level (1…7) for a lifetime growth total; growth never decreases (REWARD-008). */
export function levelOf(growth: number): number {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) if (growth >= LEVEL_THRESHOLDS[i]!) level = i + 1;
  return level;
}
export function nextThreshold(growth: number): number | null {
  return LEVEL_THRESHOLDS.find((t) => t > growth) ?? null;
}

// ---- Catalogue (§5.1, §5.2) --------------------------------------------------------------------------------------
export const COUPONS = [
  { item: 'coupon_500', face_fen: 500, points: 250, min_spend_fen: 500 },
  { item: 'coupon_1000', face_fen: 1000, points: 500, min_spend_fen: 1000 },
  { item: 'coupon_2000', face_fen: 2000, points: 1000, min_spend_fen: 2000 },
  { item: 'coupon_5000', face_fen: 5000, points: 2500, min_spend_fen: 5000 },
] as const;
export const COSMETICS = [
  { item: 'flower', slot: 'hand', points: 200 },
  { item: 'scarf', slot: 'neck', points: 300 },
  { item: 'cap', slot: 'head', points: 400 },
  { item: 'shell', slot: 'shell', points: 600 },
] as const;
/** Level exclusives: automatic from growth, never purchased, never an entitlement row. */
export const LEVEL_EXCLUSIVES = [
  { item: 'lv5_medal', slot: 'neck', min_growth: 7500 },
  { item: 'lv7_hat', slot: 'head', min_growth: 30000 },
] as const;
export const SLOTS = ['head', 'neck', 'hand', 'shell'] as const;
export type Slot = (typeof SLOTS)[number];
export type CouponItem = (typeof COUPONS)[number]['item'];
export type CosmeticItem = (typeof COSMETICS)[number]['item'];
export type ExclusiveItem = (typeof LEVEL_EXCLUSIVES)[number]['item'];
export type ShopItem = CouponItem | CosmeticItem;
export const SHOP_ITEMS: readonly ShopItem[] = [...COUPONS.map((c) => c.item), ...COSMETICS.map((c) => c.item)];
export const GOAL_ITEMS: readonly ShopItem[] = SHOP_ITEMS;
export const EQUIPPABLE: readonly string[] = [...COSMETICS.map((c) => c.item), ...LEVEL_EXCLUSIVES.map((c) => c.item)];
export const slotOf = (item: string): Slot | undefined =>
  (COSMETICS.find((c) => c.item === item) ?? LEVEL_EXCLUSIVES.find((c) => c.item === item))?.slot;
export const priceOf = (item: ShopItem): number => (COUPONS.find((c) => c.item === item) ?? COSMETICS.find((c) => c.item === item))!.points;

// ---- Referral codes (S1-b) ---------------------------------------------------------------------------------------
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 10;
/** Maps random bytes onto the alphabet by rejection sampling (no modulo bias). */
export function codeFromBytes(bytes: Uint8Array): string | null {
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let out = '';
  for (const b of bytes) {
    if (b >= limit) continue;
    out += CODE_ALPHABET[b % CODE_ALPHABET.length];
    if (out.length === CODE_LENGTH) return out;
  }
  return null;
}

// ---- Beijing windows (C4) ----------------------------------------------------------------------------------------
const BEIJING_MS = 8 * 3600_000;
/** The Beijing calendar day (YYYY-MM-DD) of an ISO instant. */
export function beijingDay(iso: string): string {
  return new Date(Date.parse(iso) + BEIJING_MS).toISOString().slice(0, 10);
}
/** The Monday (YYYY-MM-DD, Beijing) that starts the Beijing week of an ISO instant. */
export function beijingMonday(iso: string): string {
  const d = new Date(Date.parse(iso) + BEIJING_MS);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}
export function addDaysIso(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString();
}

// ---- Content criteria (§4.1) -------------------------------------------------------------------------------------
export const nonWhitespaceLength = (s: string) => [...s.replace(/\s+/gu, '')].length;
export const normalizeText = (s: string) => s.trim().replace(/\s+/gu, ' ');

// ---- Request parsing ---------------------------------------------------------------------------------------------
type Bad = { ok: false; error: 'invalid_body'; field: string };
const bad = (field: string): Bad => ({ ok: false, error: 'invalid_body', field });
const UUID4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function exactKeys(o: unknown, allowed: readonly string[], required: readonly string[]): Record<string, unknown> | null {
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return null;
  const r = o as Record<string, unknown>;
  const keys = Object.keys(r);
  if (keys.some((k) => !allowed.includes(k)) || required.some((k) => !keys.includes(k))) return null;
  return r;
}

export function parseSync(body: unknown): { ok: true } | Bad {
  return exactKeys(body, ['expected_viewer'], ['expected_viewer']) ? { ok: true } : bad('body');
}
export function parseShop(body: unknown): { ok: true; clientId: string; item: ShopItem } | Bad {
  const o = exactKeys(body, ['expected_viewer', 'client_id', 'item'], ['expected_viewer', 'client_id', 'item']);
  if (!o) return bad('body');
  if (typeof o.client_id !== 'string' || !UUID4_RE.test(o.client_id)) return bad('client_id');
  if (typeof o.item !== 'string' || !(SHOP_ITEMS as readonly string[]).includes(o.item)) return bad('item');
  return { ok: true, clientId: o.client_id, item: o.item as ShopItem };
}
export function parseEquip(body: unknown): { ok: true; slot: Slot; item: string | null } | Bad {
  const o = exactKeys(body, ['expected_viewer', 'slot', 'item'], ['expected_viewer', 'slot', 'item']);
  if (!o) return bad('body');
  if (typeof o.slot !== 'string' || !(SLOTS as readonly string[]).includes(o.slot)) return bad('slot');
  if (o.item !== null && (typeof o.item !== 'string' || !EQUIPPABLE.includes(o.item))) return bad('item');
  if (o.item !== null && slotOf(o.item as string) !== o.slot) return bad('item');
  return { ok: true, slot: o.slot as Slot, item: o.item as string | null };
}
export type SettingsInput = { expectedRevision: number; badgeVisible?: boolean; goalItem?: ShopItem | null };
export function parseSettings(body: unknown): ({ ok: true } & SettingsInput) | Bad {
  const o = exactKeys(body, ['expected_viewer', 'expected_revision', 'badge_visible', 'goal_item'], ['expected_viewer', 'expected_revision']);
  if (!o) return bad('body');
  if (!Number.isSafeInteger(o.expected_revision) || (o.expected_revision as number) < 0) return bad('expected_revision');
  if (!('badge_visible' in o) && !('goal_item' in o)) return bad('body');
  if ('badge_visible' in o && typeof o.badge_visible !== 'boolean') return bad('badge_visible');
  if ('goal_item' in o && o.goal_item !== null && (typeof o.goal_item !== 'string' || !(GOAL_ITEMS as readonly string[]).includes(o.goal_item))) return bad('goal_item');
  return {
    ok: true,
    expectedRevision: o.expected_revision as number,
    ...('badge_visible' in o ? { badgeVisible: o.badge_visible as boolean } : {}),
    ...('goal_item' in o ? { goalItem: o.goal_item as ShopItem | null } : {}),
  };
}
export function parseReadCursor(body: unknown): { ok: true; throughSeq: number } | Bad {
  const o = exactKeys(body, ['expected_viewer', 'through_seq'], ['expected_viewer', 'through_seq']);
  if (!o) return bad('body');
  if (!Number.isSafeInteger(o.through_seq) || (o.through_seq as number) < 0) return bad('through_seq');
  return { ok: true, throughSeq: o.through_seq as number };
}
