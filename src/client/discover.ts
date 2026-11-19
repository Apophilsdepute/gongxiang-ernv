// M04 (T5): client-side shapes and small pure helpers for discovery and companion profiles.
// The client only DISPLAYS what the server returns; every permission, filter and projection
// is decided server-side (D1, D4). Nothing here builds a request from untrusted text: filter
// values come only from the fixed catalogs below, so a typed or forged value never reaches
// the API (the server would refuse it anyway with 400).
import { AVAILABILITY_SLOTS, PROFILE_ACTIVITIES } from '../domain/companions.ts';
import { AREA_CODES, ORDER_CATEGORIES, PLACE_TYPES } from '../domain/orders.ts';

export { AREA_CODES, AVAILABILITY_SLOTS, ORDER_CATEGORIES, PLACE_TYPES, PROFILE_ACTIVITIES };

/** One structured card / C03 detail, exactly as GET /api/discover/orders[/:ref] returns it. */
export type ListingView = {
  ref: string;
  category: string;
  duration_min: number | null;
  price_fen: number | null;
  price_kind: 'requester_proposed';
  schedule_kind: 'fixed' | 'flexible' | null;
  fixed_start: string | null;
  window_from: string | null;
  window_to: string | null;
  window_band: string | null;
  place_type: string | null;
  city_code: string;
  area_code: string | null;
};
export type AreaBucket = { area_code: string; count: number; refs: string[] };
export type DiscoveryResult = { items: ListingView[]; areas: AreaBucket[]; total: number };

export type ProfileView = {
  profile_id: string;
  display_name: string;
  headline: string;
  activities: string[];
  rate_fen: number;
  rate_unit: 'per_hour';
  price_kind: 'companion_reference';
  availability: string[];
  service_areas: string[];
  eligibility: 'simulated_verified' | 'not_currently_eligible';
};
export type OwnProfileView = ProfileView & { listing_status: string; visible_to_requesters: boolean };
export type ProfileList = { items: ProfileView[]; total: number };

export type MeDiscovery = { discovery?: { orders: boolean; companions: boolean } };

export type OrderFilter = { category: string; area: string; place: string; from: string; to: string };
export const EMPTY_ORDER_FILTER: OrderFilter = { category: '', area: '', place: '', from: '', to: '' };
export type CompanionFilter = { activity: string; area: string };
export const EMPTY_COMPANION_FILTER: CompanionFilter = { activity: '', area: '' };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const inList = (list: readonly string[], v: string) => list.includes(v);

/**
 * Query string for GET /api/discover/orders. Only catalog values and well-formed dates are
 * included; anything else is dropped (never sent as typed). Keys are in a fixed order.
 */
export function orderQuery(f: OrderFilter): string {
  const q = new URLSearchParams();
  if (inList(ORDER_CATEGORIES, f.category)) q.set('category', f.category);
  if (inList(AREA_CODES, f.area)) q.set('area', f.area);
  if (inList(PLACE_TYPES, f.place)) q.set('place', f.place);
  // An inverted range is never sent (the server would answer 400); the screen shows a notice.
  if (!rangeInverted(f)) {
    if (DATE_RE.test(f.from)) q.set('from', f.from);
    if (DATE_RE.test(f.to)) q.set('to', f.to);
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** True when both dates are set and the start is after the end. */
export function rangeInverted(f: Pick<OrderFilter, 'from' | 'to'>): boolean {
  return DATE_RE.test(f.from) && DATE_RE.test(f.to) && f.from > f.to;
}

/** Query string for GET /api/companions (activity and area only). */
export function companionQuery(f: CompanionFilter): string {
  const q = new URLSearchParams();
  if (inList(PROFILE_ACTIVITIES, f.activity)) q.set('activity', f.activity);
  if (inList(AREA_CODES, f.area)) q.set('area', f.area);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** The cards of one district bucket, taken from the SAME response's items (list = map). */
export function cardsOfBucket(result: DiscoveryResult, areaCode: string): ListingView[] {
  const bucket = result.areas.find((a) => a.area_code === areaCode);
  if (!bucket) return [];
  const refs = new Set(bucket.refs);
  return result.items.filter((i) => refs.has(i.ref));
}

/** Whole-yuan display of an amount in fen. */
export const yuanOf = (fen: number) => String(Math.round(fen / 100));
