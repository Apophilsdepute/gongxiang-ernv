// Restricted order discovery: eligibility, expiry, filters and privacy-safe structured
// projections (M04 T1; PR-005, 006, 007, 020, 022, 023, 033; M04_PLAN.md §4–§5, §8–§9).
// Pure functions over TRUSTED database state; the clock is always passed in (`now`).
// Nothing here reads client-sent roles, statuses or identities.
//
// Privacy boundary (OD-M4-4, AC5): a discovery projection is an explicit field allowlist of
// STRUCTURED order fields plus an opaque listing reference. It never contains the order id,
// revision, requester/recipient ids or names, the recipient's area label, screening or
// moderation data, timestamps or the free-text description — not even in the C03 detail.
import type { OrderStatus } from './order-rules.ts';
import {
  AREA_CODES,
  isDate,
  ORDER_CATEGORIES,
  type OrderCategory,
  type OrderFields,
  PLACE_TYPES,
  shanghaiDate,
  DEMO_UTC_OFFSET_MINUTES,
  WINDOW_BANDS,
} from './orders.ts';
import { type Actor, type ManagerAuth, type RecipientRef, canActForRecipient, relationTo } from './recipients.ts';
import { capabilitiesOf } from './verification.ts';

export type AreaCode = (typeof AREA_CODES)[number];
export type PlaceType = (typeof PLACE_TYPES)[number];

/** Opaque listing references shown to companions instead of order ids (OD-M4-3). */
export const LISTING_REF_RE = /^l-[0-9a-f]{16}$/;

/** The trusted order fields discovery reads. */
export type DiscoverableOrder = OrderFields & {
  status: OrderStatus;
  requester_account_id: string;
  recipient_id: string;
};

/** Everything needed to decide whether an order is listed, loaded from the database. */
export type ListingContext = {
  order: DiscoverableOrder;
  /** Trusted state of the order's requesting account; undefined if it no longer exists. */
  requester: Actor | undefined;
  recipient: RecipientRef | undefined;
  auths: readonly ManagerAuth[];
  now: Date;
  /**
   * M05 (OD-M5-6, B2-D2, B2-IC1): TRUSTED, server-computed — true while a live, unexpired
   * negotiation holds this order's reservation. REQUIRED (no default), so every production call
   * site must state it; a reserved order is not listed to anyone, the reserving companion
   * included (the negotiation itself continues through the proposal endpoints).
   */
  reserved: boolean;
};

/** Viewer gate (PR-006, PR-022, PR-033): only a currently eligible companion may browse orders. */
export function canBrowseOrders(viewer: Actor): boolean {
  return capabilitiesOf(viewer).companion;
}

/** Instant of a Beijing-local 'YYYY-MM-DDTHH:mm' (China has no daylight saving time). */
function beijingInstant(local: string): number {
  return Date.parse(`${local}:00Z`) - DEMO_UTC_OFFSET_MINUTES * 60_000;
}

/** Minutes since Beijing midnight. */
function beijingMinutes(now: Date): number {
  const d = new Date(now.getTime() + DEMO_UTC_OFFSET_MINUTES * 60_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/**
 * OD-M4-5 (approved refinement b): a fixed order is open until its start instant (exclusive);
 * a flexible order is open on days before its final day, and on the final day only until the
 * END of its chosen morning/afternoon band (exclusive), not until midnight. Incomplete
 * schedules are never open (fail closed).
 */
export function scheduleStillOpen(f: Pick<OrderFields, 'schedule_kind' | 'fixed_start' | 'window_to' | 'window_band'>, now: Date): boolean {
  if (f.schedule_kind === 'fixed') {
    if (f.fixed_start === null) return false;
    const at = beijingInstant(f.fixed_start);
    return Number.isFinite(at) && at > now.getTime();
  }
  if (f.schedule_kind === 'flexible') {
    if (f.window_to === null || f.window_band === null || !Object.hasOwn(WINDOW_BANDS, f.window_band)) return false;
    const today = shanghaiDate(now);
    if (f.window_to > today) return true;
    if (f.window_to < today) return false;
    return beijingMinutes(now) < WINDOW_BANDS[f.window_band].end;
  }
  return false;
}

/**
 * Rules 1–3 of M04_PLAN.md §4, independent of who is looking (also used by the approved
 * requester-side "visible to verified companions" indicator, OD-M4-15):
 *  1. published;
 *  2. the requester can STILL act for the recipient (M03 OD-9: an active, verified requester
 *     and, for a manager, an active authorization), re-checked from the database;
 *  3. the schedule still has availability (OD-M4-5);
 *  4. (M05, OD-M5-6 / B2-D2) no live, unexpired negotiation holds the order's reservation.
 */
export function isListable(ctx: ListingContext): boolean {
  const { order, requester, recipient, auths, now } = ctx;
  if (order.status !== 'published') return false;
  if (ctx.reserved !== false) return false; // fail closed on anything but an explicit false
  if (!requester || !recipient) return false;
  if (requester.id !== order.requester_account_id || recipient.id !== order.recipient_id) return false;
  if (!canActForRecipient(requester, recipient, auths)) return false;
  return scheduleStillOpen(order, now);
}

/**
 * Rule 4 (OD-M4-6): the viewer is not on the requesting side — neither the requester nor
 * anyone with a self or active-manager relation to the recipient.
 */
export function isOwnSide(viewer: { id: string }, ctx: Pick<ListingContext, 'order' | 'recipient' | 'auths'>): boolean {
  if (viewer.id === ctx.order.requester_account_id) return true;
  return ctx.recipient !== undefined && relationTo(viewer, ctx.recipient, ctx.auths) !== null;
}

/** Full rule: eligible viewer + listable order + not own-side. */
export function isDiscoverableTo(viewer: Actor, ctx: ListingContext): boolean {
  return canBrowseOrders(viewer) && isListable(ctx) && !isOwnSide(viewer, ctx);
}

// ---- Filters (OD-M4-16: category, area, place type, date range only) --------------------

export const DISCOVERY_FILTER_KEYS = ['category', 'area', 'place', 'from', 'to'] as const;
export type DiscoveryFilter = {
  category?: OrderCategory;
  area?: AreaCode;
  place?: PlaceType;
  /** Inclusive Beijing dates 'YYYY-MM-DD'. */
  from?: string;
  to?: string;
};
export type FilterParse<F> = { ok: true; filter: F } | { ok: false; error: 'invalid_filter'; field: string };

const includes = <T>(list: readonly T[], x: unknown): x is T => list.includes(x as T);

/**
 * Untrusted query pairs → a filter. Unknown keys (e.g. a forged `role`, `status`, `include*`
 * or `persona`), repeated keys, empty or out-of-catalog values and from > to are refused
 * with `invalid_filter`; nothing is silently widened (D2).
 */
export function parseDiscoveryFilter(pairs: Iterable<readonly [string, string]>): FilterParse<DiscoveryFilter> {
  const seen = new Set<string>();
  const filter: DiscoveryFilter = {};
  for (const [key, value] of pairs) {
    if (!includes(DISCOVERY_FILTER_KEYS, key) || seen.has(key)) return { ok: false, error: 'invalid_filter', field: key };
    seen.add(key);
    const bad = (): FilterParse<DiscoveryFilter> => ({ ok: false, error: 'invalid_filter', field: key });
    if (key === 'category') {
      if (!includes(ORDER_CATEGORIES, value)) return bad();
      filter.category = value;
    } else if (key === 'area') {
      if (!includes(AREA_CODES, value)) return bad();
      filter.area = value;
    } else if (key === 'place') {
      if (!includes(PLACE_TYPES, value)) return bad();
      filter.place = value;
    } else {
      if (!isDate(value)) return bad();
      filter[key] = value;
    }
  }
  if (filter.from !== undefined && filter.to !== undefined && filter.from > filter.to) {
    return { ok: false, error: 'invalid_filter', field: 'to' };
  }
  return { ok: true, filter };
}

/** The Beijing dates an order's schedule covers: one day (fixed) or its window (flexible). */
function scheduleSpan(f: OrderFields): { first: string; last: string } | null {
  if (f.schedule_kind === 'fixed' && f.fixed_start !== null) {
    const d = f.fixed_start.slice(0, 10);
    return { first: d, last: d };
  }
  if (f.schedule_kind === 'flexible' && f.window_from !== null && f.window_to !== null) {
    return { first: f.window_from, last: f.window_to };
  }
  return null;
}

/** A date range matches when it overlaps the order's schedule span. */
export function matchesDiscoveryFilter(f: OrderFields, filter: DiscoveryFilter): boolean {
  if (filter.category !== undefined && f.category !== filter.category) return false;
  if (filter.area !== undefined && f.area_code !== filter.area) return false;
  if (filter.place !== undefined && f.place_type !== filter.place) return false;
  if (filter.from !== undefined || filter.to !== undefined) {
    const span = scheduleSpan(f);
    if (span === null) return false;
    if (filter.from !== undefined && span.last < filter.from) return false;
    if (filter.to !== undefined && span.first > filter.to) return false;
  }
  return true;
}

// ---- Projections (explicit allowlists; AC5) ------------------------------------------------

/** Exact key set of every discovery card and C03 detail. Changing it needs a privacy review. */
export const DISCOVERY_CARD_KEYS = [
  'ref',
  'category',
  'duration_min',
  'price_fen',
  'price_kind',
  'schedule_kind',
  'fixed_start',
  'window_from',
  'window_to',
  'window_band',
  'place_type',
  'city_code',
  'area_code',
] as const;

export type DiscoveryCard = {
  ref: string;
  category: OrderCategory;
  duration_min: number | null;
  price_fen: number | null;
  /** PR-018: the requester's proposed (illustrative) price, not a booking or a rate. */
  price_kind: 'requester_proposed';
  schedule_kind: OrderFields['schedule_kind'];
  fixed_start: string | null;
  window_from: string | null;
  window_to: string | null;
  window_band: OrderFields['window_band'];
  place_type: OrderFields['place_type'];
  city_code: OrderFields['city_code'];
  area_code: OrderFields['area_code'];
};

/** C01/C02 card: structured fields only, built field by field (never by spreading the row). */
export function discoveryCard(order: OrderFields, ref: string): DiscoveryCard {
  return {
    ref,
    category: order.category,
    duration_min: order.duration_min,
    price_fen: order.price_fen,
    price_kind: 'requester_proposed',
    schedule_kind: order.schedule_kind,
    fixed_start: order.schedule_kind === 'fixed' ? order.fixed_start : null,
    window_from: order.schedule_kind === 'flexible' ? order.window_from : null,
    window_to: order.schedule_kind === 'flexible' ? order.window_to : null,
    window_band: order.schedule_kind === 'flexible' ? order.window_band : null,
    place_type: order.place_type,
    city_code: order.city_code,
    area_code: order.area_code,
  };
}

/** C03 detail: the same structured allowlist — deliberately no description (OD-M4-4). */
export function discoveryDetail(order: OrderFields, ref: string): DiscoveryCard {
  return discoveryCard(order, ref);
}

const startKey = (c: DiscoveryCard) => (c.schedule_kind === 'fixed' ? (c.fixed_start ?? '') : `${c.window_from ?? ''}T00:00`);

/** Deterministic order: earliest schedule first, then ref. */
export function compareCards(a: DiscoveryCard, b: DiscoveryCard): number {
  const k = startKey(a).localeCompare(startKey(b));
  return k !== 0 ? k : a.ref.localeCompare(b.ref);
}

export type AreaBucket = { area_code: AreaCode; count: number; refs: string[] };
export type DiscoveryResult = { items: DiscoveryCard[]; areas: AreaBucket[]; total: number };

/**
 * PR-020 / AC1: the C02 map buckets are computed from THE SAME array as the C01 list, so the
 * two views can never disagree. One bucket per catalog district (district level only; no
 * coordinates or positions inside a district).
 */
export function buildDiscoveryResult(cards: readonly DiscoveryCard[]): DiscoveryResult {
  const items = [...cards].sort(compareCards);
  const areas = AREA_CODES.map((area_code) => {
    const refs = items.filter((c) => c.area_code === area_code).map((c) => c.ref);
    return { area_code, count: refs.length, refs };
  });
  return { items, areas, total: items.length };
}

/** A candidate order with its trusted listing context and its opaque ref (if it has one). */
export type DiscoveryCandidate = { ctx: ListingContext; ref: string | undefined };

/**
 * The complete discovery query for one viewer: eligibility, listability, own-side exclusion,
 * filter, projection and buckets. An order without a valid opaque ref is never shown.
 */
export function discoverFor(viewer: Actor, candidates: readonly DiscoveryCandidate[], filter: DiscoveryFilter): DiscoveryResult {
  if (!canBrowseOrders(viewer)) return buildDiscoveryResult([]);
  const cards = candidates.flatMap(({ ctx, ref }) =>
    ref !== undefined && LISTING_REF_RE.test(ref) && isDiscoverableTo(viewer, ctx) && matchesDiscoveryFilter(ctx.order, filter)
      ? [discoveryCard(ctx.order, ref)]
      : [],
  );
  return buildDiscoveryResult(cards);
}
