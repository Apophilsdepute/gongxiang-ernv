// M05 negotiation domain (T1): terms validators, strict body parsers, the proposal state
// machine, exit-vs-progress actionability, expiry, the order-reservation helper and
// privacy-safe projections (M05_PLAN.md §1.1, §3.4–§3.6, §9.2–§9.4; PR-008, 018, 019, 021,
// 023; OD-M5-1…18).
//
// Pure functions over TRUSTED database state plus untrusted request bodies; the clock is
// always passed in. Nothing here reads client-sent roles, parties, statuses or identities.
//
// Scope boundary (OD-M5-1): the end state is an AGREED proposal (意向已达成), never a booking.
// There is no appointment, consent, payment, address or free text here (OD-M5-10).
//
// Listing vs actionability (§3.4): whether an order accepts NEW applications is decided by
// discovery (`isListable`, wired in Batch 2). Whether an EXISTING proposal may progress is
// decided here and never consults discoverability.
import type { CompanionProfile } from './companions.ts';
import {
  AREA_CODES,
  BOOKING_HORIZON_DAYS,
  addDays,
  DAY_END,
  DEMO_UTC_OFFSET_MINUTES,
  DURATIONS,
  FIXED_EARLIEST_START,
  FIXED_LATEST_START,
  isLocalDateTime,
  type OrderCategory,
  ORDER_CATEGORIES,
  type OrderFields,
  PLACE_TYPES,
  PRICE_MAX_FEN,
  PRICE_MIN_FEN,
  shanghaiDate,
  START_GRID_MINUTES,
  WINDOW_BANDS,
  type WindowBand,
} from './orders.ts';

// ---- Catalogs ------------------------------------------------------------------------------

export const PROPOSAL_STATUSES = ['open', 'agreed', 'rejected', 'withdrawn', 'lapsed'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const LIVE_STATUSES = ['open', 'agreed'] as const satisfies readonly ProposalStatus[];
export const TERMINAL_STATUSES = ['rejected', 'withdrawn', 'lapsed'] as const satisfies readonly ProposalStatus[];
export const CLOSE_REASONS = ['order_matched', 'order_changed', 'order_closed', 'expired'] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];
export const PARTIES = ['requester', 'companion'] as const;
export type Party = (typeof PARTIES)[number];
export const ORIGINS = ['order', 'profile'] as const;
export type Origin = (typeof ORIGINS)[number];
export const PROPOSAL_ACTIONS = ['counter', 'accept', 'reject', 'withdraw'] as const;
export type ProposalAction = (typeof PROPOSAL_ACTIONS)[number];
/** Opaque proposal ids (no semantic content). */
export const PROPOSAL_ID_RE = /^ng-[0-9a-f]{16}$/;
/** Implementation cap on revisions per proposal (M05_PLAN.md §5, implementation details). */
export const MAX_REVISIONS = 20;

// ---- Stored rows (trusted) -----------------------------------------------------------------

export type ProposalRow = {
  id: string;
  origin: Origin;
  order_id: string | null;
  order_revision: number | null;
  profile_id: string | null;
  requester_account_id: string;
  recipient_id: string;
  companion_account_id: string;
  category: OrderCategory;
  place_type: (typeof PLACE_TYPES)[number];
  city_code: 'beijing';
  area_code: (typeof AREA_CODES)[number];
  status: ProposalStatus;
  close_reason: CloseReason | null;
  current_revision: number;
  agreed_revision: number | null;
  reserved: 0 | 1;
  created_at: string;
  updated_at: string;
};
export type RevisionRow = {
  proposal_id: string;
  revision_no: number;
  proposed_by: Party;
  proposed_by_account: string;
  start_local: string;
  duration_min: number;
  price_fen: number;
  created_at: string;
};
export type AcceptanceRow = {
  proposal_id: string;
  revision_no: number;
  party: Party;
  account_id: string;
  accepted_at: string;
};

/** The three negotiable material terms (OD-M5-3). */
export type Terms = { start_local: string; duration_min: number; price_fen: number };
/** Path B choices fixed for the whole proposal. */
export type ProfileChoice = {
  category: OrderCategory;
  place_type: (typeof PLACE_TYPES)[number];
  area_code: (typeof AREA_CODES)[number];
};

export type TermsCheck = { ok: true } | { ok: false; error: 'invalid_field' | 'schedule_out_of_range'; field: string };

const includes = <T>(list: readonly T[], x: unknown): x is T => list.includes(x as T);
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const bad = (field: string): TermsCheck => ({ ok: false, error: 'invalid_field', field });
const out = (field: string): TermsCheck => ({ ok: false, error: 'schedule_out_of_range', field });

// ---- Time ----------------------------------------------------------------------------------

/** Epoch ms of a Beijing-local 'YYYY-MM-DDTHH:mm' (China has no DST); NaN if malformed. */
export function startInstant(local: string): number {
  if (!isLocalDateTime(local)) return Number.NaN;
  return Date.parse(`${local}:00Z`) - DEMO_UTC_OFFSET_MINUTES * 60_000;
}

/** A proposal is expired once its current start is reached (OD-M5-14). Malformed → expired. */
export function isExpired(currentStart: string, now: Date): boolean {
  const at = startInstant(currentStart);
  return !Number.isFinite(at) || at <= now.getTime();
}

const isWeekend = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

/** The availability slot whose band fully contains [start, start + duration), or null. */
export function slotOf(start: string, duration: number): string | null {
  if (!isLocalDateTime(start)) return null;
  const [date, time] = start.split('T') as [string, string];
  const s = minutesOf(time);
  for (const band of Object.keys(WINDOW_BANDS) as WindowBand[]) {
    const b = WINDOW_BANDS[band];
    if (s >= b.start && s + duration <= b.end) return `${isWeekend(date) ? 'weekend' : 'weekday'}_${band}`;
  }
  return null;
}

// ---- Terms validation ----------------------------------------------------------------------

/** Field catalogs shared by both paths (durations, whole-yuan illustrative price, format). */
function checkTermFields(t: Terms): TermsCheck {
  if (!isLocalDateTime(t.start_local)) return bad('startLocal');
  if (!includes(DURATIONS, t.duration_min)) return bad('durationMin');
  const p = t.price_fen;
  if (!Number.isInteger(p) || p % 100 !== 0 || p < PRICE_MIN_FEN || p > PRICE_MAX_FEN) return bad('priceFen');
  return { ok: true };
}

/** Grid, day bounds, start strictly in the future, within the booking horizon. */
function checkCommonSchedule(t: Terms, now: Date): TermsCheck {
  const [date, time] = t.start_local.split('T') as [string, string];
  const s = minutesOf(time);
  if (s % START_GRID_MINUTES !== 0 || s < FIXED_EARLIEST_START || s > FIXED_LATEST_START) return out('startLocal');
  if (s + t.duration_min > DAY_END) return out('startLocal');
  if (isExpired(t.start_local, now)) return out('startLocal');
  if (date > addDays(shanghaiDate(now), BOOKING_HORIZON_DAYS)) return out('startLocal');
  return { ok: true };
}

/**
 * Path A (OD-M5-3, PR-021): a fixed order keeps its slot exactly; a flexible order's start must
 * be a date inside the window with start and end inside the order's band. Duration and price
 * are negotiable within the catalogs. Profile constraints are NOT applied (OD-M5-17).
 */
export function validateOrderTerms(order: OrderFields, t: Terms, now: Date): TermsCheck {
  const f = checkTermFields(t);
  if (!f.ok) return f;
  const c = checkCommonSchedule(t, now);
  if (!c.ok) return c;
  if (order.schedule_kind === 'fixed') {
    return order.fixed_start !== null && t.start_local === order.fixed_start ? { ok: true } : out('startLocal');
  }
  if (order.schedule_kind === 'flexible') {
    const { window_from: from, window_to: to, window_band: band } = order;
    if (from === null || to === null || band === null || !Object.hasOwn(WINDOW_BANDS, band)) return out('startLocal');
    const [date, time] = t.start_local.split('T') as [string, string];
    if (date < from || date > to) return out('startLocal');
    const s = minutesOf(time);
    const b = WINDOW_BANDS[band];
    if (s < b.start || s + t.duration_min > b.end) return out('startLocal');
    return { ok: true };
  }
  return out('startLocal'); // incomplete schedule: fail closed
}

/**
 * Path B (OD-M5-12, OD-M5-17): category ∈ profile activities, area ∈ service areas, park_walk
 * only in public, and the time inside a band of one of the profile's availability slots.
 */
export function validateProfileTerms(profile: CompanionProfile, choice: ProfileChoice, t: Terms, now: Date): TermsCheck {
  if (!includes(profile.activities as readonly string[], choice.category)) return bad('category');
  if (!includes(PLACE_TYPES, choice.place_type)) return bad('placeType');
  if (choice.category === 'park_walk' && choice.place_type !== 'public') return bad('placeType');
  if (!includes(profile.service_areas as readonly string[], choice.area_code)) return bad('areaCode');
  const f = checkTermFields(t);
  if (!f.ok) return f;
  const c = checkCommonSchedule(t, now);
  if (!c.ok) return c;
  const slot = slotOf(t.start_local, t.duration_min);
  if (slot === null || !includes(profile.availability as readonly string[], slot)) return out('startLocal');
  return { ok: true };
}

/** OD-M5-11: Path B default price = reference rate × hours, rounded to whole yuan, clamped. */
export function defaultProfilePrice(rateFenPerHour: number, durationMin: number): number {
  const raw = Math.round((rateFenPerHour * durationMin) / 60 / 100) * 100;
  return Math.min(PRICE_MAX_FEN, Math.max(PRICE_MIN_FEN, raw));
}

// ---- Strict body parsers (untrusted input; OD-M5-10: no free text) -------------------------

export type ParseError = { ok: false; error: 'invalid_field'; field: string };
const perr = (field: string): ParseError => ({ ok: false, error: 'invalid_field', field });
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isPositiveInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1;
const onlyKeys = (x: Record<string, unknown>, allowed: readonly string[]) => Object.keys(x).every((k) => allowed.includes(k));

const TERM_KEYS = ['startLocal', 'durationMin', 'priceFen'] as const;

function parseTermsStrict(x: Record<string, unknown>): { ok: true; terms: Terms } | ParseError {
  if (typeof x.startLocal !== 'string') return perr('startLocal');
  if (typeof x.durationMin !== 'number') return perr('durationMin');
  if (typeof x.priceFen !== 'number') return perr('priceFen');
  return { ok: true, terms: { start_local: x.startLocal, duration_min: x.durationMin, price_fen: x.priceFen } };
}

/** create-A body: exactly {startLocal, durationMin, priceFen}. */
export function parseOrderProposalBody(input: unknown): { ok: true; terms: Terms } | ParseError {
  if (!isRecord(input) || !onlyKeys(input, TERM_KEYS)) return perr('body');
  return parseTermsStrict(input);
}

const PROFILE_KEYS = ['recipientId', 'category', 'placeType', 'areaCode', ...TERM_KEYS] as const;

/** create-B body: recipient, the fixed choices, and the terms. Catalog checks come later. */
export function parseProfileProposalBody(
  input: unknown,
): { ok: true; recipientId: string; choice: ProfileChoice; terms: Terms } | ParseError {
  if (!isRecord(input) || !onlyKeys(input, PROFILE_KEYS)) return perr('body');
  if (typeof input.recipientId !== 'string') return perr('recipientId');
  if (typeof input.category !== 'string' || !includes(ORDER_CATEGORIES, input.category)) return perr('category');
  if (typeof input.placeType !== 'string') return perr('placeType');
  if (typeof input.areaCode !== 'string') return perr('areaCode');
  const t = parseTermsStrict(input);
  if (!t.ok) return t;
  return {
    ok: true,
    recipientId: input.recipientId,
    choice: {
      category: input.category,
      place_type: input.placeType as ProfileChoice['place_type'],
      area_code: input.areaCode as ProfileChoice['area_code'],
    },
    terms: t.terms,
  };
}

export type TermsPatch = Partial<Terms>;

/** counter body: {expectedRevision} plus at least one of the three terms. */
export function parseCounterBody(input: unknown): { ok: true; expectedRevision: number; patch: TermsPatch } | ParseError {
  if (!isRecord(input) || !onlyKeys(input, ['expectedRevision', ...TERM_KEYS])) return perr('body');
  if (!isPositiveInt(input.expectedRevision)) return perr('expectedRevision');
  const patch: TermsPatch = {};
  if ('startLocal' in input) {
    if (typeof input.startLocal !== 'string') return perr('startLocal');
    patch.start_local = input.startLocal;
  }
  if ('durationMin' in input) {
    if (typeof input.durationMin !== 'number') return perr('durationMin');
    patch.duration_min = input.durationMin;
  }
  if ('priceFen' in input) {
    if (typeof input.priceFen !== 'number') return perr('priceFen');
    patch.price_fen = input.priceFen;
  }
  if (Object.keys(patch).length === 0) return perr('terms');
  return { ok: true, expectedRevision: input.expectedRevision, patch };
}

/** accept / reject / withdraw body: exactly {expectedRevision}. */
export function parseActionBody(input: unknown): { ok: true; expectedRevision: number } | ParseError {
  if (!isRecord(input) || !onlyKeys(input, ['expectedRevision'])) return perr('body');
  if (!isPositiveInt(input.expectedRevision)) return perr('expectedRevision');
  return { ok: true, expectedRevision: input.expectedRevision };
}

/** Counter terms = current terms with the patch; at least one material field must change. */
export function applyCounter(current: Terms, patch: TermsPatch): { ok: true; terms: Terms } | ParseError {
  const terms: Terms = {
    start_local: patch.start_local ?? current.start_local,
    duration_min: patch.duration_min ?? current.duration_min,
    price_fen: patch.price_fen ?? current.price_fen,
  };
  const changed =
    terms.start_local !== current.start_local || terms.duration_min !== current.duration_min || terms.price_fen !== current.price_fen;
  return changed ? { ok: true, terms } : perr('terms');
}

// ---- State machine (§1.1) ------------------------------------------------------------------

export const isLive = (p: Pick<ProposalRow, 'status'>) => includes(LIVE_STATUSES, p.status);

/** Parties holding an acceptance of the CURRENT revision; older acceptances never count. */
export function currentAcceptors(p: Pick<ProposalRow, 'current_revision'>, acceptances: readonly AcceptanceRow[]): Party[] {
  return PARTIES.filter((party) => acceptances.some((a) => a.revision_no === p.current_revision && a.party === party));
}

/** The party still to accept the current revision (open proposals only). */
export function awaitingParty(p: Pick<ProposalRow, 'status' | 'current_revision'>, acceptances: readonly AcceptanceRow[]): Party | null {
  if (p.status !== 'open') return null;
  const have = currentAcceptors(p, acceptances);
  return PARTIES.find((party) => !have.includes(party)) ?? null;
}

/**
 * True while this proposal's reservation counts for listing (§9.4): reserved, live and not
 * expired. An expired reservation is ignored by derived listing at once and persisted away
 * by the next authorized write touching the order (OD-M5-18).
 */
export function holdsLiveReservation(p: Pick<ProposalRow, 'status' | 'reserved'>, currentStart: string, now: Date): boolean {
  return p.reserved === 1 && isLive(p) && !isExpired(currentStart, now);
}

type Next = { status: ProposalStatus; agreed_revision: number | null; reserved: 0 | 1 };

/** T4/T5: a counter advances the revision; on an agreed proposal it reopens it but keeps the reservation. */
export function nextAfterCounter(p: ProposalRow): Next & { current_revision: number; reopened: boolean } {
  return { status: 'open', current_revision: p.current_revision + 1, agreed_revision: null, reserved: p.reserved, reopened: p.status === 'agreed' };
}

/** T3: agreement only when both parties hold an acceptance of the current revision. */
export function nextAfterAccept(p: ProposalRow, acceptances: readonly AcceptanceRow[]): Next | null {
  if (currentAcceptors(p, acceptances).length !== PARTIES.length) return null;
  return { status: 'agreed', agreed_revision: p.current_revision, reserved: p.origin === 'order' ? 1 : 0 };
}

/** T6/T7: exits are terminal and release the agreement and the reservation (§9.3). */
export function nextAfterExit(kind: 'reject' | 'withdraw'): Next & { close_reason: null } {
  return { status: kind === 'reject' ? 'rejected' : 'withdrawn', agreed_revision: null, reserved: 0, close_reason: null };
}

/** T8/T9: lapses are terminal and release everything. */
export function nextAfterLapse(reason: CloseReason): Next & { close_reason: CloseReason } {
  return { status: 'lapsed', agreed_revision: null, reserved: 0, close_reason: reason };
}

// ---- Actionability (§3.4; OD-M5-8) ---------------------------------------------------------

/**
 * Everything needed to decide an action, loaded inside the mutating transaction (BC-1).
 * - actorCapable: the actor's own marketplace capability (companion: capabilitiesOf().companion;
 *   requester: canActForRecipient for this recipient).
 * - counterpartyCapable: the same for the other party.
 * - requesterAuthority: the requester can still act for the recipient.
 * - sourceAvailable: Path A — the order is still published at the proposal's order_revision;
 *   Path B — the profile is still public. NOT discoverability: a reserved order stays negotiable.
 */
export type ActionContext = {
  proposal: ProposalRow;
  current: RevisionRow;
  acceptances: readonly AcceptanceRow[];
  actorParty: Party;
  actorCapable: boolean;
  counterpartyCapable: boolean;
  requesterAuthority: boolean;
  sourceAvailable: boolean;
  now: Date;
  /**
   * M06 (OD-M6-5, B15): a confirmed booking freezes the agreement. Counter, reject and withdraw
   * are refused with 409 booking_confirmed (cancel the booking first). Optional: absent = false.
   */
  bookingConfirmed?: boolean;
};

export type ActionError =
  | 'invalid_transition'
  | 'proposal_unavailable'
  | 'requester_not_eligible'
  | 'companion_not_eligible'
  | 'revision_limit'
  | 'booking_confirmed';
export type ActionCheck = { ok: true; noop: boolean } | { ok: false; error: ActionError };

/**
 * Exit actions (reject, withdraw) only reduce commitment: allowed to any party that can read
 * the proposal while it is live and not expired. Progress actions (counter, accept) need the
 * actor's own capability (403) and the counterparty, requester authority and source (409).
 * Expired proposals allow no action (409). Repeating one's own acceptance of the current
 * revision is an idempotent no-op.
 */
export function checkAction(c: ActionContext, action: ProposalAction): ActionCheck {
  const p = c.proposal;
  if (!isLive(p)) return { ok: false, error: 'invalid_transition' };
  if (c.bookingConfirmed === true && action !== 'accept') return { ok: false, error: 'booking_confirmed' };
  const expired = isExpired(c.current.start_local, c.now);
  if (action === 'accept' && currentAcceptors(p, c.acceptances).includes(c.actorParty)) {
    return expired ? { ok: false, error: 'proposal_unavailable' } : { ok: true, noop: true };
  }
  if (action === 'reject' && (p.status !== 'open' || awaitingParty(p, c.acceptances) !== c.actorParty)) {
    return { ok: false, error: 'invalid_transition' };
  }
  if (expired) return { ok: false, error: 'proposal_unavailable' };
  if (action === 'reject' || action === 'withdraw') return { ok: true, noop: false };
  if (!c.actorCapable) {
    return { ok: false, error: c.actorParty === 'requester' ? 'requester_not_eligible' : 'companion_not_eligible' };
  }
  if (!c.counterpartyCapable || !c.requesterAuthority || !c.sourceAvailable) return { ok: false, error: 'proposal_unavailable' };
  if (action === 'counter' && p.current_revision >= MAX_REVISIONS) return { ok: false, error: 'revision_limit' };
  return { ok: true, noop: false };
}

/** Actions that would currently succeed with an effect (for the UI; the server re-checks). */
export function allowedActions(c: ActionContext): ProposalAction[] {
  return PROPOSAL_ACTIONS.filter((a) => {
    const r = checkAction(c, a);
    return r.ok && !r.noop;
  });
}

/** Progress is blocked (shown 暂不可推进) for a live, unexpired proposal. */
export function isProgressBlocked(c: ActionContext): boolean {
  if (!isLive(c.proposal) || isExpired(c.current.start_local, c.now)) return false;
  return !c.actorCapable || !c.counterpartyCapable || !c.requesterAuthority || !c.sourceAvailable;
}

// ---- Projections (§3.6; OD-M5-9) — explicit allowlists, built field by field ---------------

export type ReferencePrice = {
  price_fen: number;
  kind: 'requester_proposed' | 'companion_reference';
  unit: 'per_order' | 'per_hour';
};
export type RevisionView = {
  revision_no: number;
  proposed_by: Party;
  start_local: string;
  duration_min: number;
  price_fen: number;
  created_at: string;
  accepted_by: Party[];
};
type Derived = { now: Date; allowed: ProposalAction[]; blocked: boolean };

const COMMON_KEYS = [
  'proposal_id',
  'origin',
  'category',
  'place_type',
  'city_code',
  'area_code',
  'reference_price_fen',
  'reference_price_kind',
  'reference_price_unit',
  'status',
  'close_reason',
  'current_revision',
  'agreed_revision',
  'awaiting',
  'expired',
  'blocked',
  'my_party',
  'revisions',
  'actions_allowed',
] as const;
export const COMPANION_VIEW_KEYS = [...COMMON_KEYS, 'listing_ref'] as const;
export const REQUESTER_VIEW_KEYS = [...COMMON_KEYS, 'order_id', 'recipient', 'companion'] as const;

function revisionViews(revs: readonly RevisionRow[], accs: readonly AcceptanceRow[]): RevisionView[] {
  return [...revs]
    .sort((a, b) => a.revision_no - b.revision_no)
    .map((r) => ({
      revision_no: r.revision_no,
      proposed_by: r.proposed_by,
      start_local: r.start_local,
      duration_min: r.duration_min,
      price_fen: r.price_fen,
      created_at: r.created_at,
      accepted_by: PARTIES.filter((party) => accs.some((a) => a.revision_no === r.revision_no && a.party === party)),
    }));
}

function commonView(p: ProposalRow, revs: readonly RevisionRow[], accs: readonly AcceptanceRow[], ref: ReferencePrice, d: Derived, me: Party) {
  const current = revs.find((r) => r.revision_no === p.current_revision);
  return {
    proposal_id: p.id,
    origin: p.origin,
    category: p.category,
    place_type: p.place_type,
    city_code: p.city_code,
    area_code: p.area_code,
    reference_price_fen: ref.price_fen,
    reference_price_kind: ref.kind,
    reference_price_unit: ref.unit,
    status: p.status,
    close_reason: p.close_reason,
    current_revision: p.current_revision,
    agreed_revision: p.agreed_revision,
    awaiting: awaitingParty(p, accs),
    expired: isLive(p) && (current === undefined || isExpired(current.start_local, d.now)),
    blocked: d.blocked,
    my_party: me,
    revisions: revisionViews(revs, accs),
    actions_allowed: [...d.allowed],
  };
}

/**
 * Companion side: structured terms only. Never the order id, order revision, requester or
 * recipient ids/names/relation, the description, or any account id.
 */
export function companionProposalView(
  p: ProposalRow,
  revs: readonly RevisionRow[],
  accs: readonly AcceptanceRow[],
  extra: { listingRef: string | null; reference: ReferencePrice },
  d: Derived,
) {
  return { ...commonView(p, revs, accs, extra.reference, d, 'companion'), listing_ref: extra.listingRef };
}

/**
 * Requester side: their own order id / recipient (already visible to them in M03), and the
 * companion ONLY as {profile_id, public alias, derived eligibility} — never the persona.
 */
export function requesterProposalView(
  p: ProposalRow,
  revs: readonly RevisionRow[],
  accs: readonly AcceptanceRow[],
  extra: {
    recipient: { id: string; display_name: string };
    companion: { profile_id: string; display_name: string; eligibility: 'simulated_verified' | 'not_currently_eligible' };
    reference: ReferencePrice;
  },
  d: Derived,
) {
  return {
    ...commonView(p, revs, accs, extra.reference, d, 'requester'),
    order_id: p.origin === 'order' ? p.order_id : null,
    recipient: { id: extra.recipient.id, display_name: extra.recipient.display_name },
    companion: {
      profile_id: extra.companion.profile_id,
      display_name: extra.companion.display_name,
      eligibility: extra.companion.eligibility,
    },
  };
}
