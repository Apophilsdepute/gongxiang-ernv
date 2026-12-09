// RW-B2 (AUTH-RW-B2; RW_B2_REPORT.md §0): the client side of the RW-B1 rewards API.
// - Reads: the accepted M09 identity-bound poll (`useM9Live`, member mode). Every rewards response carries `viewer`;
//   an answer for another identity is never applied.
// - Writes: POST through the accepted M08 `mutate`, and PUT through the M10 `write`. Both carry
//   X-Expected-Generation and expected_viewer, and discard stale answers.
// - The server decides every balance, price, eligibility, ownership and read state. Nothing here is authorization.
// - Values shown come from the server. The pure catalogue constants are imported only to label and order items.
import { COSMETICS, COUPON_VALIDITY_DAYS, COUPONS, LEVEL_EXCLUSIVES, LEVEL_NAMES, LEVEL_THRESHOLDS, SLOTS, type Slot } from '../domain/rewards.ts';
import { dictionaries, type Locale, type MessageKey } from './i18n.ts';
import { currentViewer, identityGeneration } from './identity.ts';

// ---- Server shapes ---------------------------------------------------------------------------------------------

export type Coupon = { id: string; face_fen: number; min_spend_fen: number; issued_at: string; expires_at: string; status: 'available' | 'expired' };
export type RewardsEntry = { seq: number; kind: string; points: number; source_at: string; at: string; read: boolean };
export type RewardsMe = {
  viewer: string;
  balance: number;
  growth: number;
  level: number;
  next_threshold: number | null;
  goal: { item: string; points: number; progress: number } | null;
  coupons: Coupon[];
  owned: string[];
  exclusives: string[];
  equipped: Partial<Record<Slot, string>>;
  settings: { badge_visible: boolean; goal_item: string | null; revision: number };
  code: string | null;
  unread: number;
  read_through_seq: number;
  journal: RewardsEntry[];
};
export type RewardsPage = { viewer: string; category: 'rewards'; items: RewardsEntry[]; next_cursor: string | null };

export { COSMETICS, COUPON_VALIDITY_DAYS, COUPONS, LEVEL_EXCLUSIVES, SLOTS };
export type { Slot };

// ---- Levels ----------------------------------------------------------------------------------------------------

/** The localized name of a level number 1…7 (D-RW-B1-2: the number is an internal API representation). */
export function levelName(locale: Locale, level: unknown): string | null {
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > LEVEL_NAMES.length) return null;
  const n = LEVEL_NAMES[level - 1]!;
  return locale === 'en' ? n.en : n.zh;
}

/**
 * Progress inside the current level, from the server's growth and next threshold. The current level's floor is
 * the highest threshold at or below growth. At the top level there is no next threshold.
 */
export function levelProgress(growth: number, next: number | null): { percent: number; remaining: number | null } {
  if (next === null) return { percent: 100, remaining: null };
  const floor = LEVEL_THRESHOLDS.filter((t) => t <= growth).at(-1) ?? 0;
  const span = Math.max(1, next - floor);
  return { percent: Math.max(0, Math.min(100, Math.floor(((growth - floor) * 100) / span))), remaining: Math.max(0, next - growth) };
}

/**
 * VI-3C: the seven levels for display only: the localized name and the growth needed, from the domain constants.
 * The current level is never derived here; the screen marks the one the server reported.
 */
export function levelLadder(locale: Locale): { level: number; name: string; min: number }[] {
  return LEVEL_THRESHOLDS.map((min, i) => ({ level: i + 1, name: levelName(locale, i + 1) ?? '—', min }));
}

// ---- Catalogue labels ------------------------------------------------------------------------------------------

/** A dictionary key for a code, with a generic fallback (an unknown code never breaks the screen). */
export function rwKey(group: 'item' | 'kind' | 'slot', code: string | null | undefined): MessageKey {
  const k = `rw.${group}.${code ?? ''}`;
  return (code && Object.hasOwn(dictionaries['zh-CN'], k) ? k : `rw.${group}.other`) as MessageKey;
}

/** ¥ amount from fen, without trailing zeros (500 → "5", 1050 → "10.5"). */
export const yuan = (fen: number) => (Number.isFinite(fen) ? String(Math.round(fen) / 100) : '—');

export const priceOfItem = (item: string): number | null =>
  (COUPONS.find((c) => c.item === item) ?? COSMETICS.find((c) => c.item === item))?.points ?? null;

// ---- Coupon suggestion (OD-R09: informational; no checkout effect) ---------------------------------------------

/**
 * The deterministic, informational wallet suggestion (AUTH-RW-B2-FINAL-CORRECTIONS-AND-CONCURRENCY-DIAGNOSTICS §B):
 * 1. available, unexpired coupons only (the server decides the status on the demo clock; an expired coupon or one
 *    past its own expiry at `now` is never suggested, C3);
 * 2. the largest face value;
 * 3. the earliest expiry;
 * 4. the coupon id (stable).
 * The wallet has no booking amount, so this is not a guaranteed checkout discount; the minimum spend is shown with
 * it. It is a read-only quote: it changes nothing and has no checkout, payment or redemption effect.
 */
export function suggestCoupon(coupons: readonly Coupon[], now?: string): Coupon | null {
  const ok = coupons.filter((c) => c.status === 'available' && (now === undefined || c.expires_at > now));
  ok.sort((a, b) => b.face_fen - a.face_fen || (a.expires_at < b.expires_at ? -1 : a.expires_at > b.expires_at ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return ok[0] ?? null;
}

/**
 * D-RW-B2-2: the opt-out is a display preference held in memory for this tab and this identity. It is never stored in
 * the browser (the accepted no-client-storage rule) and never sent to the server. It is forgotten on reload and on
 * any identity change (persona switch, logout, reset), so it can never carry over to another person.
 */
let suggestOff: { generation: number; viewer: string } | null = null;
export function suggestionsHidden(): boolean {
  const v = currentViewer();
  return v !== null && suggestOff !== null && suggestOff.viewer === v && suggestOff.generation === identityGeneration();
}
export function setSuggestionsHidden(hidden: boolean): void {
  const v = currentViewer();
  suggestOff = hidden && v !== null ? { generation: identityGeneration(), viewer: v } : null;
}

/**
 * Review F3: the purchase attempt ids, held for this tab and identity (like the opt-out) so that a section switch or a
 * remount cannot lose them. An attempt's client_id is reused only while its outcome is unknown, so a retry of the same
 * attempt can never buy twice; a definitive answer ends it. Any identity change forgets every attempt.
 */
let shopAttempts: { generation: number; viewer: string; ids: Map<string, string> } | null = null;
function attemptsForIdentity(): Map<string, string> | null {
  const v = currentViewer();
  if (v === null) return null;
  const g = identityGeneration();
  if (shopAttempts === null || shopAttempts.viewer !== v || shopAttempts.generation !== g) shopAttempts = { generation: g, viewer: v, ids: new Map() };
  return shopAttempts.ids;
}
/** The client_id for this item's current attempt: the pending one if its outcome is unknown, otherwise a new one. */
export function shopAttemptId(item: string, fresh: () => string): string {
  const ids = attemptsForIdentity();
  if (ids === null) return fresh();
  const id = ids.get(item) ?? fresh();
  ids.set(item, id);
  return id;
}
/** A definitive answer ends the attempt. */
export function endShopAttempt(item: string): void {
  attemptsForIdentity()?.delete(item);
}

// ---- Wardrobe ----------------------------------------------------------------------------------------------------

export const slotOfItem = (item: string): Slot | null =>
  (COSMETICS.find((c) => c.item === item) ?? LEVEL_EXCLUSIVES.find((c) => c.item === item))?.slot ?? null;

/** What the viewer may wear: purchased cosmetics plus the level exclusives the server reported as unlocked. */
export const wearable = (me: Pick<RewardsMe, 'owned' | 'exclusives'>): string[] => [...me.owned, ...me.exclusives].filter((i) => slotOfItem(i) !== null);

// ---- Notices -------------------------------------------------------------------------------------------------------

/** The `through_seq` for "mark all read": the highest seq the viewer actually received in the list shown (C8). */
export function throughSeq(items: readonly { seq: number }[]): number | null {
  let max: number | null = null;
  for (const i of items) if (Number.isSafeInteger(i.seq) && i.seq >= 0 && (max === null || i.seq > max)) max = i.seq;
  return max;
}

// ---- Errors --------------------------------------------------------------------------------------------------------

const ERROR_KEYS: Record<string, MessageKey> = {
  insufficient_points: 'rw.err.insufficient',
  already_owned: 'rw.err.alreadyOwned',
  not_owned: 'rw.err.notOwned',
  stale_revision: 'rw.err.stale',
  idempotency_key_reused: 'rw.err.generic',
  account_restricted: 'rw.err.restricted',
  invalid_body: 'rw.err.generic',
};
export function rwErrorKey(status: number, code: unknown): MessageKey {
  if (status === 0) return 'error.offline';
  if (status === -1) return 'error.msg.neutral';
  return (typeof code === 'string' && ERROR_KEYS[code]) || 'rw.err.generic';
}
