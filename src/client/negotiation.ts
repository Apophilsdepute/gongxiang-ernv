// M05 Batch 3 (T5): client-side shapes and pure helpers for the negotiation screens (C04, C05
// direct request, E03, negotiation detail, 我的协商). The client only DISPLAYS what the server's
// approved projections return and offers inputs from fixed catalogs; every permission, validation
// and state change is decided server-side (BC-1, B3-IC3).
//
// B3-IC1 (uncertain writes): a network failure, timeout or 5xx on a mutation is NEVER treated as
// a failure. The helpers below compare a freshly fetched, authorized state with what was
// submitted and answer confirmed / not_applied / inconclusive / lost_access; only
// confirmed or not_applied are evidence, and nothing here ever retries a write.
import { AVAILABILITY_SLOTS } from '../domain/companions.ts';
import { DURATIONS, PRICE_MAX_FEN, PRICE_MIN_FEN, WINDOW_BANDS, addDays } from '../domain/orders.ts';
import { defaultProfilePrice, slotOf } from '../domain/negotiation.ts';
import type { ListingView, ProfileView } from './discover.ts';

export { AVAILABILITY_SLOTS, DURATIONS, defaultProfilePrice };
export const PRICE_MIN_YUAN = PRICE_MIN_FEN / 100;
export const PRICE_MAX_YUAN = PRICE_MAX_FEN / 100;

export type Party = 'requester' | 'companion';
export type Action = 'counter' | 'accept' | 'reject' | 'withdraw';
export type RevisionView = {
  revision_no: number;
  proposed_by: Party;
  start_local: string;
  duration_min: number;
  price_fen: number;
  created_at: string;
  accepted_by: Party[];
};
type Common = {
  proposal_id: string;
  origin: 'order' | 'profile';
  category: string;
  place_type: string;
  city_code: string;
  area_code: string;
  reference_price_fen: number;
  reference_price_kind: 'requester_proposed' | 'companion_reference';
  reference_price_unit: 'per_order' | 'per_hour';
  status: 'open' | 'agreed' | 'rejected' | 'withdrawn' | 'lapsed';
  close_reason: string | null;
  current_revision: number;
  agreed_revision: number | null;
  awaiting: Party | null;
  expired: boolean;
  blocked: boolean;
  revisions: RevisionView[];
  actions_allowed: Action[];
};
/** Companion-side projection (no requester/recipient identity, no order id, no description). */
export type CompanionProposal = Common & { my_party: 'companion'; listing_ref: string | null };
/** Requester-side projection (the companion only by public alias). */
export type RequesterProposal = Common & {
  my_party: 'requester';
  order_id: string | null;
  recipient: { id: string; display_name: string };
  companion: { profile_id: string; display_name: string; eligibility: string };
};
export type ProposalView = CompanionProposal | RequesterProposal;
export type ProposalList = { items: ProposalView[]; total: number };
export type Terms = { startLocal: string; durationMin: number; priceFen: number };

export const isLive = (p: Pick<ProposalView, 'status'>) => p.status === 'open' || p.status === 'agreed';
export const currentOf = (p: ProposalView): RevisionView | undefined => p.revisions.find((r) => r.revision_no === p.current_revision);
export const termsOf = (r: Pick<RevisionView, 'start_local' | 'duration_min' | 'price_fen'>): Terms => ({
  startLocal: r.start_local,
  durationMin: r.duration_min,
  priceFen: r.price_fen,
});
export const sameTerms = (a: Terms, b: Terms) => a.startLocal === b.startLocal && a.durationMin === b.durationMin && a.priceFen === b.priceFen;

/** True when an earlier revision had been accepted by both parties (an agreement was reopened). */
export function wasReopened(p: Pick<ProposalView, 'status' | 'revisions' | 'current_revision'>): boolean {
  return p.status === 'open' && p.revisions.some((r) => r.revision_no < p.current_revision && r.accepted_by.length === 2);
}

export type Banner = 'agreed' | 'reopened' | 'awaiting_me' | 'awaiting_other' | 'blocked' | 'expired' | 'rejected' | 'withdrawn' | 'lapsed';
/** The single state banner for a proposal, from the server's derived fields only. */
export function bannerOf(p: ProposalView): Banner {
  if (p.status === 'rejected' || p.status === 'withdrawn' || p.status === 'lapsed') return p.status;
  if (p.expired) return 'expired';
  if (p.blocked) return 'blocked';
  if (p.status === 'agreed') return 'agreed';
  if (wasReopened(p)) return 'reopened';
  return p.awaiting === p.my_party ? 'awaiting_me' : 'awaiting_other';
}

// ---- Terms inputs from fixed catalogs (the server re-validates everything) ----------------------

const GRID = 30;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** All start times on the 30-minute grid between 08:00 and 19:30 whose end is ≤ 20:00. */
export function dayStartTimes(durationMin: number): string[] {
  const out: string[] = [];
  for (let m = 8 * 60; m <= 19 * 60 + 30; m += GRID) if (m + durationMin <= 20 * 60) out.push(hhmm(m));
  return out;
}
/** Start times inside a band (start ≥ band start, end ≤ band end). */
export function bandStartTimes(band: keyof typeof WINDOW_BANDS, durationMin: number): string[] {
  const b = WINDOW_BANDS[band];
  const out: string[] = [];
  for (let m = b.start; m + durationMin <= b.end; m += GRID) out.push(hhmm(m));
  return out;
}
/** Every date of an inclusive 'YYYY-MM-DD' range (bounded, for flexible windows). */
export function datesBetween(from: string, to: string, max = 31): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < max; d = addDays(d, 1)) out.push(d);
  return out;
}

/** C04: the start options a listing allows (fixed slot kept exactly; flexible: window × band). */
export function listingStartOptions(l: ListingView, durationMin: number): string[] {
  if (l.schedule_kind === 'fixed') return l.fixed_start ? [l.fixed_start] : [];
  if (l.schedule_kind === 'flexible' && l.window_from && l.window_to && l.window_band && Object.hasOwn(WINDOW_BANDS, l.window_band)) {
    const times = bandStartTimes(l.window_band as keyof typeof WINDOW_BANDS, durationMin);
    return datesBetween(l.window_from, l.window_to).flatMap((d) => times.map((t) => `${d}T${t}`));
  }
  return [];
}

/** C05: start times on a date that fit one of the profile's availability slots. */
export function profileStartTimes(p: Pick<ProfileView, 'availability'>, date: string, durationMin: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  return dayStartTimes(durationMin).filter((time) => {
    const slot = slotOf(`${date}T${time}`, durationMin);
    return slot !== null && p.availability.includes(slot);
  });
}

/** Whole-yuan price clamped to the illustrative range. */
export function clampYuan(y: number): number {
  if (!Number.isFinite(y)) return PRICE_MIN_YUAN;
  return Math.min(PRICE_MAX_YUAN, Math.max(PRICE_MIN_YUAN, Math.round(y)));
}

// ---- B3-IC1: reconciliation of uncertain writes --------------------------------------------------

/** A mutation outcome the client cannot rely on: no response, a timeout or a server error. */
export const isUncertain = (status: number) => status === 0 || status >= 500;

export type Reconciled =
  | { kind: 'confirmed'; proposalId: string }
  | { kind: 'not_applied' }
  | { kind: 'inconclusive' }
  | { kind: 'lost_access' };

/**
 * After an uncertain party action, compare the proposal as it was (`before`) with a fresh,
 * authorized fetch (`fetchStatus`, `after`). Evidence rules:
 *  - counter: confirmed when the revision advanced by one, the new revision was proposed by me
 *    and carries exactly the submitted terms; not_applied when nothing changed at all.
 *  - accept: confirmed when the same revision now carries my acceptance; not_applied when the
 *    same revision still lacks it and nothing else changed.
 *  - reject / withdraw: confirmed when the status is now rejected / withdrawn; not_applied when
 *    the proposal is unchanged and still live.
 *  - anything else (someone else changed it meanwhile, or the fetch itself failed): inconclusive.
 *  - 401/403/404: lost_access (final; never recreated client-side).
 */
export function reconcileAction(
  before: ProposalView,
  action: Action,
  submitted: Terms | null,
  fetchStatus: number,
  after: ProposalView | null,
): Reconciled {
  if (fetchStatus === 401 || fetchStatus === 403 || fetchStatus === 404) return { kind: 'lost_access' };
  if (fetchStatus !== 200 || !after || after.proposal_id !== before.proposal_id) return { kind: 'inconclusive' };
  const unchanged =
    after.current_revision === before.current_revision &&
    after.status === before.status &&
    JSON.stringify(currentOf(after)?.accepted_by ?? []) === JSON.stringify(currentOf(before)?.accepted_by ?? []);
  const me = before.my_party;
  const ok = { kind: 'confirmed', proposalId: after.proposal_id } as const;
  if (action === 'counter') {
    const cur = currentOf(after);
    if (after.current_revision === before.current_revision + 1 && cur?.proposed_by === me && submitted && sameTerms(termsOf(cur), submitted)) return ok;
    return unchanged ? { kind: 'not_applied' } : { kind: 'inconclusive' };
  }
  if (action === 'accept') {
    const cur = currentOf(after);
    if (after.current_revision === before.current_revision && cur?.accepted_by.includes(me)) return ok;
    return unchanged ? { kind: 'not_applied' } : { kind: 'inconclusive' };
  }
  const target = action === 'reject' ? 'rejected' : 'withdrawn';
  if (after.status === target && after.current_revision === before.current_revision) return ok;
  return unchanged && isLive(after) ? { kind: 'not_applied' } : { kind: 'inconclusive' };
}

export type CreateCriteria =
  | { origin: 'order'; listingRef: string; terms: Terms }
  | { origin: 'profile'; profileId: string; recipientId: string; terms: Terms };

/**
 * After an uncertain create, look in the caller's OWN accessible proposals (GET /api/proposals
 * returns only proposals the caller is a party to) for exactly one proposal matching the origin,
 * the listing (Path A) or the profile and recipient (Path B), and whose FIRST revision is mine
 * with exactly the submitted terms. One match: confirmed. No match: not_applied. More than one,
 * or a failed fetch: inconclusive.
 */
export function reconcileCreate(criteria: CreateCriteria, fetchStatus: number, list: ProposalList | null): Reconciled {
  if (fetchStatus === 401 || fetchStatus === 403) return { kind: 'lost_access' };
  if (fetchStatus !== 200 || !list) return { kind: 'inconclusive' };
  const matches = list.items.filter((p) => {
    const first = p.revisions.find((r) => r.revision_no === 1);
    if (!first || first.proposed_by !== p.my_party || !sameTerms(termsOf(first), criteria.terms) || p.origin !== criteria.origin) return false;
    if (criteria.origin === 'order') return p.my_party === 'companion' && p.listing_ref === criteria.listingRef;
    return p.my_party === 'requester' && p.companion.profile_id === criteria.profileId && p.recipient.id === criteria.recipientId;
  });
  if (matches.length === 1) return { kind: 'confirmed', proposalId: matches[0]!.proposal_id };
  return matches.length === 0 ? { kind: 'not_applied' } : { kind: 'inconclusive' };
}

/**
 * B3-IC2: when C03 is no longer available, the caller's OWN live proposal for that listing (from
 * the caller-scoped GET /api/proposals), or null. Never reveals anyone else's negotiation.
 */
export function ownLiveProposalForListing(list: ProposalList | null, listingRef: string): string | null {
  if (!list) return null;
  const mine = list.items.filter((p) => p.my_party === 'companion' && p.listing_ref === listingRef && isLive(p));
  return mine.length === 1 ? mine[0]!.proposal_id : null;
}

/** 我的协商 grouping: live first (most recent revision first), then closed. */
export function groupProposals(items: readonly ProposalView[]): { live: ProposalView[]; closed: ProposalView[] } {
  const last = (p: ProposalView) => currentOf(p)?.created_at ?? '';
  const byRecent = (a: ProposalView, b: ProposalView) => last(b).localeCompare(last(a)) || a.proposal_id.localeCompare(b.proposal_id);
  return { live: items.filter(isLive).sort(byRecent), closed: items.filter((p) => !isLive(p)).sort(byRecent) };
}
