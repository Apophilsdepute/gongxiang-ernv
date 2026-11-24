// M05 Batch 3 (T5): client-side shapes and pure helpers for the negotiation screens (C04, C05
// direct request, E03, negotiation detail, 我的协商). The client only DISPLAYS what the server's
// approved projections return and offers inputs from fixed catalogs; every permission, validation
// and state change is decided server-side (BC-1, B3-IC3).
//
// B3-IC1 (uncertain writes): a network failure, timeout or 5xx on a mutation is NEVER treated as
// a failure. The helpers below compare a freshly fetched, authorized state with what was
// submitted and answer with neutral outcomes (reflected / not_applied / found / not_found /
// inconclusive / lost_access) that never claim which request produced a state; nothing here
// ever retries a write.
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
  /** M06 (B2-Q1, R5): requester-only F02 booking summary; absent on the companion projection. */
  booking?: {
    id: string;
    status: 'pending' | 'confirmed' | 'void' | 'cancelled';
    sub_stage: 'awaiting_venue' | 'awaiting_consent' | 'awaiting_payment' | 'stale' | null;
  } | null;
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

/**
 * The typed whole-yuan price, or null when it is not a whole number inside the illustrative range.
 * The raw text is kept while the user types (no clamping per keystroke); submit stays disabled
 * until the text is valid, so the submitted price is always the price shown.
 */
export function parseYuan(text: string): number | null {
  const s = text.trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const y = Number(s);
  return y >= PRICE_MIN_YUAN && y <= PRICE_MAX_YUAN ? y : null;
}

// ---- F4: which of two projections of the same proposal is newer --------------------------------

const STATUS_RANK: Record<ProposalView['status'], number> = { open: 0, agreed: 1, rejected: 2, withdrawn: 2, lapsed: 2 };
export type Order = 'newer' | 'same' | 'older' | 'unordered';
/**
 * Orders `a` relative to `b` from what the projection proves (no server sequence number exists):
 * a higher current revision is newer; on the same revision, a later state in the one-way
 * progression open → agreed → terminal, or a superset of the acceptances on that revision, is
 * newer. Anything contradictory (e.g. two different terminal states, or each side holding an
 * acceptance the other lacks) is unordered.
 */
export function compareViews(a: ProposalView, b: ProposalView): Order {
  if (a.proposal_id !== b.proposal_id) return 'unordered';
  if (a.current_revision !== b.current_revision) return a.current_revision > b.current_revision ? 'newer' : 'older';
  const ra = STATUS_RANK[a.status];
  const rb = STATUS_RANK[b.status];
  if (ra === 2 && rb === 2 && a.status !== b.status) return 'unordered';
  const accA = currentOf(a)?.accepted_by ?? [];
  const accB = currentOf(b)?.accepted_by ?? [];
  const aCoversB = accB.every((x) => accA.includes(x));
  const bCoversA = accA.every((x) => accB.includes(x));
  if (!aCoversB && !bCoversA) return 'unordered';
  const acc = aCoversB && bCoversA ? 0 : aCoversB ? 1 : -1;
  const st = Math.sign(ra - rb);
  if (st === 0 && acc === 0) return 'same';
  if (st >= 0 && acc >= 0) return 'newer';
  if (st <= 0 && acc <= 0) return 'older';
  return 'unordered';
}

/**
 * The view to show: the polled projection replaces the result of the user's own last action only
 * when it is provably at least as new; a delayed (older) or unordered poll never discards it.
 */
export function pickView(polled: ProposalView | null, own: ProposalView | null): ProposalView | null {
  if (!own) return polled;
  if (!polled) return own;
  const o = compareViews(polled, own);
  return o === 'newer' || o === 'same' ? polled : own;
}

// ---- B3-IC1: reconciliation of uncertain writes --------------------------------------------------

/** A mutation outcome the client cannot rely on: no response, a timeout or a server error. */
export const isUncertain = (status: number) => status === 0 || status >= 500;
/** A 2xx whose body is not the expected projection is just as uncertain (B3-IC1). */
export const isUnreadableSuccess = (status: number, ok: boolean) => status >= 200 && status < 300 && !ok;

/**
 * Neutral outcomes. None of them claims WHICH request produced a state (another tab or device of
 * the same person may have acted too):
 *  - reflected: the latest authorized state already shows the requested outcome;
 *  - not_applied: the latest state proves the requested change did not take effect;
 *  - inconclusive: no fresh authorized state could be obtained;
 *  - lost_access: 401/403/404, final for the screen.
 */
export type ActionOutcome = { kind: 'reflected' } | { kind: 'not_applied' } | { kind: 'inconclusive' } | { kind: 'lost_access' };

/**
 * After an uncertain party action sent with `expectedRevision`, decide from a fresh authorized
 * fetch. Revisions and acceptances are immutable and every revision (with its acceptances) is in
 * the projection, so the history is evidence even after later changes by the other party:
 *  - counter: revision expectedRevision+1 exists, proposed by me with exactly the submitted terms
 *    → reflected; otherwise → not_applied (a counter can only create that one revision).
 *  - accept: revision expectedRevision lists my acceptance → reflected; otherwise → not_applied.
 *  - reject / withdraw: the status is now that terminal status → reflected; otherwise (still
 *    live, or closed in another way, which is frozen) → not_applied.
 */
export function reconcileAction(
  ctx: { proposalId: string; me: Party; expectedRevision: number },
  action: Action,
  submitted: Terms | null,
  fetchStatus: number,
  after: ProposalView | null,
): ActionOutcome {
  if (fetchStatus === 401 || fetchStatus === 403 || fetchStatus === 404) return { kind: 'lost_access' };
  if (fetchStatus !== 200 || !after || after.proposal_id !== ctx.proposalId || !Array.isArray(after.revisions)) return { kind: 'inconclusive' };
  const at = (n: number) => after.revisions.find((r) => r.revision_no === n);
  if (action === 'counter') {
    const next = at(ctx.expectedRevision + 1);
    if (!next) return after.current_revision <= ctx.expectedRevision ? { kind: 'not_applied' } : { kind: 'inconclusive' };
    return next.proposed_by === ctx.me && submitted !== null && sameTerms(termsOf(next), submitted) ? { kind: 'reflected' } : { kind: 'not_applied' };
  }
  if (action === 'accept') {
    const r = at(ctx.expectedRevision);
    if (!r) return { kind: 'inconclusive' };
    return r.accepted_by.includes(ctx.me) ? { kind: 'reflected' } : { kind: 'not_applied' };
  }
  return after.status === (action === 'reject' ? 'rejected' : 'withdrawn') ? { kind: 'reflected' } : { kind: 'not_applied' };
}

export type CreateCriteria =
  | { origin: 'order'; listingRef: string; terms: Terms }
  | { origin: 'profile'; profileId: string; recipientId: string; category: string; placeType: string; areaCode: string; terms: Terms };

/**
 * Create outcomes, again without claiming which request created anything:
 *  - found: exactly one authorized proposal of mine matches the submission (offered as a link);
 *  - not_found: none matches, and nothing new that matches has appeared (re-enables the form);
 *  - inconclusive: the list could not be fetched, several candidates match, or a closed match
 *    exists that cannot be told apart from an older one (the pre-submit snapshot failed);
 *  - lost_access: 401/403.
 */
export type CreateOutcome = { kind: 'found'; proposalId: string } | { kind: 'not_found' } | { kind: 'inconclusive' } | { kind: 'lost_access' };

const matchesCreate = (c: CreateCriteria, p: ProposalView): boolean => {
  const first = p.revisions.find((r) => r.revision_no === 1);
  if (!first || first.proposed_by !== p.my_party || !sameTerms(termsOf(first), c.terms) || p.origin !== c.origin) return false;
  if (c.origin === 'order') return p.my_party === 'companion' && p.listing_ref === c.listingRef;
  return (
    p.my_party === 'requester' &&
    p.companion.profile_id === c.profileId &&
    p.recipient.id === c.recipientId &&
    p.category === c.category &&
    p.place_type === c.placeType &&
    p.area_code === c.areaCode
  );
};

/**
 * After an uncertain create, inspect the caller's OWN accessible proposals (GET /api/proposals is
 * caller-scoped). `beforeIds` is the set of proposal ids taken just before the submit, or null if
 * that snapshot could not be fetched. Closed proposals that already existed (e.g. an earlier,
 * withdrawn application with the same terms) are never taken as evidence.
 */
export function reconcileCreate(criteria: CreateCriteria, fetchStatus: number, list: ProposalList | null, beforeIds: ReadonlySet<string> | null): CreateOutcome {
  if (fetchStatus === 401 || fetchStatus === 403) return { kind: 'lost_access' };
  if (fetchStatus !== 200 || !list || !Array.isArray(list.items)) return { kind: 'inconclusive' };
  const matches = list.items.filter((p) => matchesCreate(criteria, p));
  const live = matches.filter(isLive);
  if (live.length === 1) return { kind: 'found', proposalId: live[0]!.proposal_id };
  if (live.length > 1) return { kind: 'inconclusive' };
  if (beforeIds === null) return matches.length === 0 ? { kind: 'not_found' } : { kind: 'inconclusive' };
  const fresh = matches.filter((p) => !beforeIds.has(p.proposal_id));
  if (fresh.length === 0) return { kind: 'not_found' };
  return fresh.length === 1 ? { kind: 'found', proposalId: fresh[0]!.proposal_id } : { kind: 'inconclusive' };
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
