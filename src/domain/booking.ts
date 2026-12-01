// M06 booking domain (T1): pure functions over TRUSTED database rows plus untrusted request
// bodies. The clock is always passed in. Nothing here reads client-sent roles, statuses,
// identities, consent methods or actors (M06_PLAN.md §4–§7; OD-M6-1…18; C1–C4).
//
// Scope: a booking is created from an AGREED M05 proposal at its agreed revision. It carries a
// fictional venue (companion acceptance), simulated prior consent from the recipient channel,
// and at most one internal mock charge. Everything is fictional; no real payment, consent,
// address or notification exists (PR-039, PR-042).
import { isExpired, isLive, type ProposalRow, startInstant } from './negotiation.ts';
import { PLACE_TYPES } from './orders.ts';
import type { RecipientRef } from './recipients.ts';
import { defaultM07ViewFields, type m07ViewFields } from './visits.ts';

const includes = <T extends string>(list: readonly T[], x: unknown): x is T => list.includes(x as T);

// ---- Catalogs ------------------------------------------------------------------------------

export const BOOKING_STATUSES = ['pending', 'confirmed', 'void', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const VOID_REASONS = [
  'venue_declined',
  'consent_refused',
  'consent_withdrawn',
  'terms_changed',
  'proposal_closed',
  'expired',
  'requester_cancelled',
  'companion_cancelled',
  'manager_authority_revoked',
] as const;
export type VoidReason = (typeof VOID_REASONS)[number];
export const CANCEL_REASONS = ['requester_cancelled', 'companion_cancelled', 'consent_withdrawn', 'manager_authority_revoked'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
export const END_REASONS = [...new Set<string>([...VOID_REASONS, ...CANCEL_REASONS])] as readonly (VoidReason | CancelReason)[];
export type EndReason = VoidReason | CancelReason;
/** Bookings that ended through the RECIPIENT channel (OD-M6-4 Option D). Venue declines never count. */
export const RECIPIENT_DECLINE_REASONS = ['consent_refused', 'consent_withdrawn'] as const;

export const CONSENT_DECISIONS = ['grant', 'refuse', 'withdraw'] as const;
export type ConsentDecision = (typeof CONSENT_DECISIONS)[number];
export const CONSENT_METHODS = ['self_account', 'operator_simulation'] as const;
export type ConsentMethod = (typeof CONSENT_METHODS)[number];
export const CONSENT_STAGES = ['prior'] as const;
export const LEDGER_KINDS = ['charge', 'release'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];
export const PLACE_KINDS = PLACE_TYPES;

export const BOOKING_ID_RE = /^bk-[0-9a-f]{16}$/;
export const MEETING_PLACE_ID_RE = /^mp-[0-9a-f]{16}$/;
export const CONSENT_ID_RE = /^vc-[0-9a-f]{16}$/;
export const LEDGER_ID_RE = /^ml-[0-9a-f]{16}$/;
/** Client-generated idempotency key: a lowercase UUID v4 (crypto.randomUUID()). */
export const IDEMPOTENCY_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** Literal actor stored for OPS-simulated consent (never a persona id). */
export const OPERATOR_ACTOR = 'operator';

// ---- Stored rows (trusted) -----------------------------------------------------------------

export type MeetingPlaceRow = {
  id: string;
  kind: 'home' | 'public';
  recipient_id: string | null;
  area_code: string | null;
  label_public_zh: string;
  label_public_en: string;
  label_party_zh: string;
  label_party_en: string;
  detail_zh: string;
  detail_en: string;
};

export type BookingRow = {
  id: string;
  proposal_id: string;
  revision_no: number;
  recipient_id: string;
  requester_account_id: string;
  companion_account_id: string;
  meeting_place_id: string;
  start_local: string;
  start_min: number;
  end_min: number;
  duration_min: number;
  amount_fen: number;
  status: BookingStatus;
  end_reason: EndReason | null;
  version: number;
  consent_seq: number;
  venue_accepted_at: string | null;
  venue_accepted_by: string | null;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
  ended_at: string | null;
};

export type ConsentRow = {
  id: string;
  booking_id: string;
  seq: number;
  revision_no: number;
  meeting_place_id: string;
  stage: 'prior';
  decision: ConsentDecision;
  method: ConsentMethod;
  actor: string;
  at: string;
};

export type LedgerRow = {
  id: string;
  booking_id: string;
  kind: LedgerKind;
  amount_fen: number;
  payer_account_id: string;
  idempotency_key: string | null;
  at: string;
};

// ---- Time ----------------------------------------------------------------------------------

/** UTC epoch minutes of a Beijing-local start; equals SQL (strftime('%s', start_local) - 28800) / 60. */
export function startMinOf(local: string): number {
  const ms = startInstant(local);
  return Number.isFinite(ms) ? Math.floor(ms / 60000) : Number.NaN;
}

/** Half-open interval overlap: [a0, a1) ∩ [b0, b1) ≠ ∅. */
export const overlaps = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[1] && b[0] < a[1];

export type ConfirmedPhase = 'before_start' | 'in_window' | 'after_end';

export function confirmedPhase(b: Pick<BookingRow, 'start_min' | 'end_min'>, now: Date): ConfirmedPhase {
  const t = now.getTime();
  if (t < b.start_min * 60000) return 'before_start';
  if (t < b.end_min * 60000) return 'in_window';
  return 'after_end';
}

const beforeStart = (b: Pick<BookingRow, 'start_min'>, now: Date) => now.getTime() < b.start_min * 60000;

// ---- Derived state (Blocker 2) -------------------------------------------------------------

/**
 * A pending booking counts only while its proposal is still agreed at EXACTLY its revision,
 * its start is in the future, and the requester still has a relation (self or active manager)
 * to the recipient. A booking row that still says `pending` is otherwise stale.
 */
export function effectivelyLive(b: BookingRow, p: ProposalRow, requesterRelation: boolean, now: Date): boolean {
  return (
    b.status === 'pending' &&
    p.id === b.proposal_id &&
    p.status === 'agreed' &&
    p.agreed_revision === b.revision_no &&
    p.current_revision === b.revision_no &&
    beforeStart(b, now) &&
    requesterRelation
  );
}

/** The true reason a pending booking is stale (null if it is not stale on proposal/time grounds). */
export function staleReason(b: BookingRow, p: ProposalRow, now: Date): 'terms_changed' | 'proposal_closed' | 'expired' | null {
  if (!isLive(p)) return p.status === 'lapsed' && p.close_reason === 'expired' ? 'expired' : 'proposal_closed';
  if (p.status !== 'agreed' || p.agreed_revision !== b.revision_no || p.current_revision !== b.revision_no) return 'terms_changed';
  if (!beforeStart(b, now)) return 'expired';
  return null;
}

/** Progress conditions loaded in the transaction (M05 actionContext equivalents). */
export type ProgressFlags = {
  /** Requester is still self or an ACTIVE manager of the recipient (revocation → false). */
  requesterRelation: boolean;
  /** Requester has requester capability (restriction → false; a derived, reversible hold). */
  requesterCapable: boolean;
  companionCapable: boolean;
  /** Path A: order still published at the proposal's order revision; Path B: profile public. */
  sourceAvailable: boolean;
};

export const progressReady = (b: BookingRow, p: ProposalRow, f: ProgressFlags, now: Date) =>
  effectivelyLive(b, p, f.requesterRelation, now) && f.requesterCapable && f.companionCapable && f.sourceAvailable;

export function latestConsent(consents: readonly ConsentRow[]): ConsentRow | null {
  let best: ConsentRow | null = null;
  for (const c of consents) if (best === null || c.seq > best.seq) best = c;
  return best;
}

export type SubStage = 'awaiting_venue' | 'awaiting_consent' | 'awaiting_payment' | 'stale';

export function subStage(b: BookingRow, p: ProposalRow, consents: readonly ConsentRow[], requesterRelation: boolean, now: Date): SubStage | null {
  if (b.status !== 'pending') return null;
  if (!effectivelyLive(b, p, requesterRelation, now)) return 'stale';
  if (b.venue_accepted_at === null) return 'awaiting_venue';
  return latestConsent(consents)?.decision === 'grant' ? 'awaiting_payment' : 'awaiting_consent';
}

/** OD-M6-2: own account if the recipient has one, else OPS simulation. Mutually exclusive. */
export function consentChannel(recipient: RecipientRef): ConsentMethod {
  return recipient.self_account_id !== null ? 'self_account' : 'operator_simulation';
}

export const isRecipientDecline = (b: Pick<BookingRow, 'end_reason'>) => includes(RECIPIENT_DECLINE_REASONS, b.end_reason);

// ---- Actionability (§4.3) ------------------------------------------------------------------

export type BookingAction = 'venue' | 'grant' | 'refuse' | 'withdraw' | 'cancel';
export type ActionabilityError = 'booking_unavailable' | 'invalid_transition' | 'venue_not_agreed' | 'visit_window_ended' | 'visit_started';
export type Actionability = { ok: true } | { ok: false; error: ActionabilityError };

export type ActionabilityCtx = {
  booking: BookingRow;
  proposal: ProposalRow;
  consents: readonly ConsentRow[];
  flags: ProgressFlags;
  now: Date;
};

const no = (error: ActionabilityError): Actionability => ({ ok: false, error });
const yes: Actionability = { ok: true };

/**
 * The single authoritative decision for venue and consent decisions and party cancellation.
 * Actor/channel identity is checked by the caller BEFORE this (404 for non-parties). Progress
 * actions (venue, grant) need every progress condition; exits (refuse, withdraw, cancel) only
 * need a live booking. A stale pending booking refuses everything.
 */
export function bookingActionability(c: ActionabilityCtx, action: BookingAction): Actionability {
  const b = c.booking;
  const live = effectivelyLive(b, c.proposal, c.flags.requesterRelation, c.now);
  const latest = latestConsent(c.consents)?.decision ?? null;

  if (b.status === 'confirmed') {
    const phase = confirmedPhase(b, c.now);
    if (action === 'withdraw') return phase === 'after_end' ? no('visit_window_ended') : yes;
    if (action === 'cancel') return phase === 'before_start' ? yes : no('visit_started');
    return no('invalid_transition');
  }
  if (b.status !== 'pending' || !live) return no('booking_unavailable');

  switch (action) {
    case 'venue':
      if (!progressReady(b, c.proposal, c.flags, c.now)) return no('booking_unavailable');
      return b.venue_accepted_at === null ? yes : no('invalid_transition');
    case 'grant':
      if (!progressReady(b, c.proposal, c.flags, c.now)) return no('booking_unavailable');
      if (b.venue_accepted_at === null) return no('venue_not_agreed');
      return latest === 'grant' ? no('invalid_transition') : yes;
    case 'refuse':
      if (b.venue_accepted_at === null) return no('venue_not_agreed');
      return latest === 'grant' ? no('invalid_transition') : yes;
    case 'withdraw':
      return latest === 'grant' ? yes : no('invalid_transition');
    case 'cancel':
      return yes;
  }
}

// ---- Write patterns U1–U5 (§4.2) -----------------------------------------------------------

export type BookingWrite =
  | { kind: 'venue_accept'; companionId: string }
  | { kind: 'grant' }
  | { kind: 'void'; reason: VoidReason }
  | { kind: 'confirm' }
  | { kind: 'cancel'; reason: CancelReason };

/** The ONLY producer of booking patches. Identity columns are always copied unchanged. */
export function nextBookingWrite(b: BookingRow, w: BookingWrite, now: Date): BookingRow {
  const t = now.toISOString();
  const base: BookingRow = { ...b, version: b.version + 1, updated_at: t > b.updated_at ? t : b.updated_at };
  switch (w.kind) {
    case 'venue_accept':
      return { ...base, venue_accepted_at: t, venue_accepted_by: w.companionId };
    case 'grant':
      return { ...base, consent_seq: b.consent_seq + 1 };
    case 'void':
      return {
        ...base,
        status: 'void',
        end_reason: w.reason,
        ended_at: t,
        consent_seq: includes(RECIPIENT_DECLINE_REASONS, w.reason) ? b.consent_seq + 1 : b.consent_seq,
      };
    case 'confirm':
      return { ...base, status: 'confirmed', confirmed_at: t };
    case 'cancel':
      return {
        ...base,
        status: 'cancelled',
        end_reason: w.reason,
        ended_at: t,
        consent_seq: w.reason === 'consent_withdrawn' ? b.consent_seq + 1 : b.consent_seq,
      };
  }
}

// ---- Option D (OD-M6-4, §6) ----------------------------------------------------------------

export type RescheduleError = 'recipient_declined' | 'reschedule_required' | 'reschedule_used';

/**
 * D-1: never re-request a declined revision. D-2: after one decline, one rescheduled revision
 * only, which must change start or duration (price-only changes are refused). D-3: after two
 * declines nothing more. `bookings` = every booking ever made on the proposal.
 */
export function rescheduleCheck(
  bookings: readonly BookingRow[],
  next: { revision_no: number; start_local: string; duration_min: number },
): { ok: true } | { ok: false; error: RescheduleError } {
  const declines = bookings.filter(isRecipientDecline);
  if (declines.length === 0) return { ok: true };
  if (declines.length >= 2) return { ok: false, error: 'recipient_declined' };
  const d = declines[0]!;
  if (next.revision_no <= d.revision_no) return { ok: false, error: 'recipient_declined' };
  if (next.start_local === d.start_local && next.duration_min === d.duration_min) return { ok: false, error: 'reschedule_required' };
  const used = bookings.some((b) => b.revision_no > d.revision_no && b.revision_no !== next.revision_no);
  return used ? { ok: false, error: 'reschedule_used' } : { ok: true };
}

/** After a booking-ending event that must end the proposal: never a second transition on a terminal row. */
export function proposalTransitionAfterEnd(p: ProposalRow, currentStart: string, now: Date): 'withdraw' | 'lapse_expired' | 'none' {
  if (!isLive(p)) return 'none';
  return isExpired(currentStart, now) ? 'lapse_expired' : 'withdraw';
}

// ---- Mock payment (§5, C1): authority strictly before any idempotency-key lookup -----------

export type PayError =
  | 'not_found'
  | 'requester_not_eligible'
  | 'invalid_field'
  | 'idempotency_key_reused'
  | 'booking_cancelled'
  | 'booking_unavailable'
  | 'already_confirmed'
  | 'stale_version'
  | 'consent_required'
  | 'schedule_conflict';

export type PayInput = {
  actorId: string;
  booking: BookingRow | undefined;
  /** P3: payer is still self or ACTIVE manager. */
  payerRelation: boolean;
  /** P4: payer has requester capability. */
  payerCapable: boolean;
  input: unknown;
  /**
   * The charge (on ANY booking, by ANY payer) carrying this key, if one exists. A function is
   * called LAZILY, only after P2–P5 pass (C1: no key lookup before authority).
   */
  keyCharge: LedgerRow | null | ((key: string) => LedgerRow | null);
  /** This booking's charge, if any. */
  bookingCharge: LedgerRow | null;
  progressReady: boolean;
  latestDecision: ConsentDecision | null;
  overlap: boolean;
};

export type PayDecision =
  | { ok: true; action: 'charge'; key: string }
  | { ok: true; action: 'replay' }
  | { ok: false; error: PayError; field?: string };

export function payDecision(x: PayInput): PayDecision {
  const b = x.booking;
  if (!b || b.requester_account_id !== x.actorId) return { ok: false, error: 'not_found' }; // P2
  if (!x.payerRelation) return { ok: false, error: 'not_found' }; // P3
  if (!x.payerCapable) return { ok: false, error: 'requester_not_eligible' }; // P4
  const body = parsePayBody(x.input); // P5
  if (!body.ok) return { ok: false, error: 'invalid_field', field: body.field };
  // P6a: generic — never reveals whose booking/charge holds the key.
  const keyCharge = typeof x.keyCharge === 'function' ? x.keyCharge(body.idempotencyKey) : x.keyCharge;
  if (keyCharge !== null && keyCharge.booking_id !== b.id) return { ok: false, error: 'idempotency_key_reused' };
  if (b.status === 'cancelled') return { ok: false, error: 'booking_cancelled' }; // P6b
  if (b.status === 'void') return { ok: false, error: 'booking_unavailable' }; // P6c
  if (b.status === 'confirmed') {
    return x.bookingCharge !== null && x.bookingCharge.idempotency_key === body.idempotencyKey
      ? { ok: true, action: 'replay' } // P6d
      : { ok: false, error: 'already_confirmed' }; // P6e
  }
  if (body.expectedVersion !== b.version) return { ok: false, error: 'stale_version' }; // P7
  if (!x.progressReady) return { ok: false, error: 'booking_unavailable' }; // P7b
  if (x.latestDecision !== 'grant') return { ok: false, error: 'consent_required' };
  if (x.overlap) return { ok: false, error: 'schedule_conflict' };
  return { ok: true, action: 'charge', key: body.idempotencyKey };
}

/** The only mock "payment provider": synchronous, pure, no I/O (Issue 7). */
export type MockPaymentAdapter = (intent: { bookingId: string; amountFen: number; payer: string }) => 'approved' | 'declined';
export const alwaysApprove: MockPaymentAdapter = () => 'approved';

// ---- Revocation plan (OD-M6-9 Option B, §7) ------------------------------------------------

export type RevocationPlan = {
  voids: { bookingId: string; reason: VoidReason }[];
  cancels: string[];
  lapsedAudits: { bookingId: string; phase: 'in_window' | 'after_end' }[];
  proposals: { proposalId: string; transition: 'withdraw' | 'lapse_expired' }[];
};

export function bookingRevocationPlan(
  ctx: { managerId: string; recipientId: string; now: Date },
  proposals: readonly { proposal: ProposalRow; currentStart: string }[],
  bookings: readonly BookingRow[],
): RevocationPlan {
  const mine = (x: { requester_account_id: string; recipient_id: string }) =>
    x.requester_account_id === ctx.managerId && x.recipient_id === ctx.recipientId;
  const byId = new Map(proposals.map((x) => [x.proposal.id, x.proposal]));
  const plan: RevocationPlan = { voids: [], cancels: [], lapsedAudits: [], proposals: [] };
  for (const b of bookings) {
    if (!mine(b)) continue;
    if (b.status === 'pending') {
      const p = byId.get(b.proposal_id);
      const stale = p ? staleReason(b, p, ctx.now) : 'proposal_closed';
      plan.voids.push({ bookingId: b.id, reason: stale ?? 'manager_authority_revoked' });
    } else if (b.status === 'confirmed') {
      const phase = confirmedPhase(b, ctx.now);
      if (phase === 'before_start') plan.cancels.push(b.id);
      else plan.lapsedAudits.push({ bookingId: b.id, phase });
    }
  }
  for (const { proposal: p, currentStart } of proposals) {
    if (!mine(p)) continue;
    const t = proposalTransitionAfterEnd(p, currentStart, ctx.now);
    if (t !== 'none') plan.proposals.push({ proposalId: p.id, transition: t });
  }
  return plan;
}

// ---- Venue (B4) ----------------------------------------------------------------------------

export function venueCompatible(place: MeetingPlaceRow, p: ProposalRow): boolean {
  if (place.kind !== p.place_type) return false;
  return place.kind === 'home' ? place.recipient_id === p.recipient_id : place.area_code === p.area_code;
}

// ---- Strict body parsers (untrusted input; no free text) -----------------------------------

export type ParseFail = { ok: false; error: 'invalid_field'; field: string };
const perr = (field: string): ParseFail => ({ ok: false, error: 'invalid_field', field });
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isPosInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1;
const onlyKeys = (x: Record<string, unknown>, keys: readonly string[]) => Object.keys(x).every((k) => keys.includes(k));

export function parseCreateBookingBody(input: unknown): { ok: true; expectedRevision: number; meetingPlaceId: string } | ParseFail {
  if (!isRecord(input) || !onlyKeys(input, ['expectedRevision', 'meetingPlaceId'])) return perr('body');
  if (!isPosInt(input.expectedRevision)) return perr('expectedRevision');
  if (typeof input.meetingPlaceId !== 'string' || !MEETING_PLACE_ID_RE.test(input.meetingPlaceId)) return perr('meetingPlaceId');
  return { ok: true, expectedRevision: input.expectedRevision, meetingPlaceId: input.meetingPlaceId };
}

export function parseVersionBody(input: unknown): { ok: true; expectedVersion: number } | ParseFail {
  if (!isRecord(input) || !onlyKeys(input, ['expectedVersion'])) return perr('body');
  if (!isPosInt(input.expectedVersion)) return perr('expectedVersion');
  return { ok: true, expectedVersion: input.expectedVersion };
}

export function parseDecisionBody<D extends string>(input: unknown, allowed: readonly D[]): { ok: true; expectedVersion: number; decision: D } | ParseFail {
  if (!isRecord(input) || !onlyKeys(input, ['expectedVersion', 'decision'])) return perr('body');
  if (!isPosInt(input.expectedVersion)) return perr('expectedVersion');
  if (!includes(allowed, input.decision)) return perr('decision');
  return { ok: true, expectedVersion: input.expectedVersion, decision: input.decision };
}

export function parseOpsConsentBody(input: unknown): { ok: true; bookingId: string; expectedVersion: number; decision: ConsentDecision } | ParseFail {
  if (!isRecord(input) || !onlyKeys(input, ['bookingId', 'expectedVersion', 'decision'])) return perr('body');
  if (typeof input.bookingId !== 'string' || !BOOKING_ID_RE.test(input.bookingId)) return perr('bookingId');
  if (!isPosInt(input.expectedVersion)) return perr('expectedVersion');
  if (!includes(CONSENT_DECISIONS, input.decision)) return perr('decision');
  return { ok: true, bookingId: input.bookingId, expectedVersion: input.expectedVersion, decision: input.decision };
}

export function parsePayBody(input: unknown): { ok: true; expectedVersion: number; idempotencyKey: string } | ParseFail {
  if (!isRecord(input) || !onlyKeys(input, ['expectedVersion', 'idempotencyKey'])) return perr('body');
  if (!isPosInt(input.expectedVersion)) return perr('expectedVersion');
  if (typeof input.idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_RE.test(input.idempotencyKey)) return perr('idempotencyKey');
  return { ok: true, expectedVersion: input.expectedVersion, idempotencyKey: input.idempotencyKey };
}

// ---- Projections (§9.3; F2) — explicit allowlists, built field by field --------------------

type ViewExtra = {
  place: MeetingPlaceRow;
  proposal: ProposalRow;
  consents: readonly ConsentRow[];
  hasCharge: boolean;
  hasRelease: boolean;
  now: Date;
  requesterRelation?: boolean;
  actionsAllowed?: readonly string[];
  /** M07 §C.8 (AUTH-M07-B2): the additive effective_status / visit / money fields, computed by the store. */
  m07?: ReturnType<typeof m07ViewFields>;
};

function commonBookingView(b: BookingRow, x: ViewExtra) {
  const m07 = x.m07 ?? defaultM07ViewFields(b, { hasCharge: x.hasCharge, hasRelease: x.hasRelease }, x.now);
  return {
    booking_id: b.id,
    status: b.status,
    end_reason: b.end_reason,
    sub_stage: subStage(b, x.proposal, x.consents, x.requesterRelation ?? true, x.now),
    phase: b.status === 'confirmed' ? confirmedPhase(b, x.now) : null,
    version: b.version,
    start_local: b.start_local,
    duration_min: b.duration_min,
    amount_fen: b.amount_fen,
    category: x.proposal.category,
    place_type: x.proposal.place_type,
    area_code: x.proposal.area_code,
    venue_accepted: b.venue_accepted_at !== null,
    actions_allowed: [...(x.actionsAllowed ?? [])],
    effective_status: m07.effective_status,
    visit: m07.visit,
    money: m07.money,
  };
}

export const COMPANION_BOOKING_VIEW_KEYS = [
  'booking_id',
  'status',
  'end_reason',
  'sub_stage',
  'phase',
  'version',
  'start_local',
  'duration_min',
  'amount_fen',
  'category',
  'place_type',
  'area_code',
  'venue_accepted',
  'actions_allowed',
  'effective_status',
  'visit',
  'money',
  'venue_label_zh',
  'venue_label_en',
  'meeting_detail_available',
] as const;

/**
 * The end reason as the COMPANION may see it (M06 Batch 2 adversarial review; §9.3): reasons that
 * would reveal the requester side's identity type (manager revocation) or the recipient's own
 * decision (refusal/withdrawal), or the requester's choice, collapse to one neutral value.
 */
export const COMPANION_END_REASONS = ['venue_declined', 'companion_cancelled', 'terms_changed', 'proposal_closed', 'expired', 'ended_by_requester_side'] as const;
export function companionEndReason(r: BookingRow['end_reason']): (typeof COMPANION_END_REASONS)[number] | null {
  if (r === null) return null;
  return r === 'venue_declined' || r === 'companion_cancelled' || r === 'terms_changed' || r === 'proposal_closed' || r === 'expired'
    ? r
    : 'ended_by_requester_side';
}

/** Companion: PUBLIC (non-identifying) venue label only; no requester/recipient identity, no D3. */
export function companionBookingView(b: BookingRow, x: ViewExtra & { detailAvailable: boolean }) {
  return {
    ...commonBookingView(b, x),
    end_reason: companionEndReason(b.end_reason),
    venue_label_zh: x.place.label_public_zh,
    venue_label_en: x.place.label_public_en,
    meeting_detail_available: x.detailAvailable,
  };
}

export const PARTY_BOOKING_VIEW_KEYS = [
  'booking_id',
  'proposal_id',
  'status',
  'end_reason',
  'sub_stage',
  'phase',
  'version',
  'start_local',
  'duration_min',
  'amount_fen',
  'category',
  'place_type',
  'area_code',
  'venue_accepted',
  'actions_allowed',
  'effective_status',
  'visit',
  'money',
  'venue_label_zh',
  'venue_label_en',
  'recipient_display_name',
  'companion_alias',
  'consent_status',
  'payment_status',
  'reschedule_state',
] as const;

export type RescheduleState = 'none' | 'one_used' | 'ended';

/** Requester / self-recipient: PARTY venue label; consent status only (never evidence or actor). */
export function partyBookingView(
  b: BookingRow,
  x: ViewExtra & { recipientName: string; companionAlias: string; rescheduleState: RescheduleState },
) {
  const latest = latestConsent(x.consents)?.decision ?? null;
  const consent_status = latest === null ? 'pending' : latest === 'grant' ? 'granted' : latest === 'refuse' ? 'refused' : 'withdrawn';
  return {
    ...commonBookingView(b, x),
    proposal_id: b.proposal_id,
    venue_label_zh: x.place.label_party_zh,
    venue_label_en: x.place.label_party_en,
    recipient_display_name: x.recipientName,
    companion_alias: x.companionAlias,
    consent_status,
    payment_status: x.hasRelease ? 'released_simulated' : x.hasCharge ? 'paid_simulated' : 'not_paid',
    reschedule_state: x.rescheduleState,
  };
}

/** Option D state for the requester view. */
export function rescheduleStateOf(bookings: readonly BookingRow[]): RescheduleState {
  const n = bookings.filter(isRecipientDecline).length;
  return n === 0 ? 'none' : n === 1 ? 'one_used' : 'ended';
}

// ---- M06 Batch 2 (T4; R3, R5, R1): role-aware actions, F02 selection, OPS projection ---------

/** Every action a party view can advertise, in a fixed order. */
export const BOOKING_ACTIONS = ['venue_accept', 'venue_decline', 'consent_grant', 'consent_refuse', 'consent_withdraw', 'pay', 'cancel'] as const;
export type BookingActionName = (typeof BOOKING_ACTIONS)[number];

/** The caller's roles on one booking, derived server-side (never from the request). */
export type BookingRoles = {
  /** The booking's requester, still self or an ACTIVE manager (revoked → false). */
  requester: boolean;
  /** The recipient's own account (own-account consent channel only). */
  selfRecipient: boolean;
  /** The selected companion. */
  companion: boolean;
  /** The self-recipient's account is active (a restricted recipient may refuse/withdraw, never grant). */
  selfRecipientActive: boolean;
};

export type ActionsCtx = ActionabilityCtx & {
  roles: BookingRoles;
  channel: ConsentMethod;
  /** This booking's charge, if any (payment rules). */
  bookingCharge: LedgerRow | null;
  /** The booking would overlap another confirmed booking of its companion or recipient. */
  overlap: boolean;
};

/** A syntactically valid key used ONLY to evaluate the payment preconditions; never stored. */
const PROBE_KEY = '00000000-0000-4000-8000-000000000000';

/**
 * R3: the actions this caller may START now, as the intersection of role, consent channel,
 * eligibility/authority, lifecycle/version, venue/consent prerequisites and payment rules. Every
 * entry is decided by the same functions the store uses (bookingActionability, payDecision), so an
 * advertised action is never refused under unchanged state. OPS decisions never appear here.
 * The C1 idempotent replay of a confirmed payment is not a new action and is not advertised.
 */
export function actionsFor(c: ActionsCtx): BookingActionName[] {
  const out = new Set<BookingActionName>();
  const ok = (a: BookingAction) => bookingActionability(c, a).ok;
  if (c.roles.companion && ok('venue')) {
    out.add('venue_accept');
    out.add('venue_decline');
  }
  if (c.roles.selfRecipient && c.channel === 'self_account') {
    if (c.roles.selfRecipientActive && ok('grant')) out.add('consent_grant');
    if (ok('refuse')) out.add('consent_refuse');
    if (ok('withdraw')) out.add('consent_withdraw');
  }
  if (c.roles.requester && c.booking.status === 'pending') {
    const d = payDecision({
      actorId: c.booking.requester_account_id,
      booking: c.booking,
      payerRelation: c.flags.requesterRelation,
      payerCapable: c.flags.requesterCapable,
      input: { expectedVersion: c.booking.version, idempotencyKey: PROBE_KEY },
      keyCharge: null,
      bookingCharge: c.bookingCharge,
      progressReady: progressReady(c.booking, c.proposal, c.flags, c.now),
      latestDecision: latestConsent(c.consents)?.decision ?? null,
      overlap: c.overlap,
    });
    if (d.ok && d.action === 'charge') out.add('pay');
  }
  if ((c.roles.requester || c.roles.companion) && ok('cancel')) out.add('cancel');
  return BOOKING_ACTIONS.filter((a) => out.has(a));
}

/** R1: the OPS-simulated decisions currently permitted (accountless recipients only). */
export function opsDecisionsFor(c: ActionabilityCtx & { channel: ConsentMethod }): ConsentDecision[] {
  if (c.channel !== 'operator_simulation') return [];
  return CONSENT_DECISIONS.filter((d) => bookingActionability(c, d).ok);
}

/**
 * R5: the one booking the requester's F02 summary shows for a proposal, deterministically: the
 * confirmed booking; else the effectively live pending one; else the latest by
 * (updated_at DESC, created_at DESC, id DESC); undefined if there is none.
 */
export function selectSummaryBooking(
  bookings: readonly BookingRow[],
  p: ProposalRow,
  requesterRelation: boolean,
  now: Date,
): BookingRow | undefined {
  const confirmed = bookings.find((b) => b.status === 'confirmed');
  if (confirmed) return confirmed;
  const live = bookings.find((b) => effectivelyLive(b, p, requesterRelation, now));
  if (live) return live;
  const cmp = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
  return [...bookings].sort((a, b) => cmp(a.updated_at, b.updated_at) || cmp(a.created_at, b.created_at) || cmp(a.id, b.id))[0];
}

export const BOOKING_SUMMARY_KEYS = ['id', 'status', 'sub_stage'] as const;

export const OPS_BOOKING_VIEW_KEYS = [
  'booking_id',
  'version',
  'status',
  'sub_stage',
  'phase',
  'start_local',
  'duration_min',
  'category',
  'place_type',
  'area_code',
  'venue_label_zh',
  'venue_label_en',
  'recipient_display_name',
  'companion_alias',
  'decisions_allowed',
] as const;

/**
 * R1: the neutral OPS projection for an accountless recipient's booking. Explicit allowlist: NO
 * amount or price, NO D3 detail, NO decline count, NO account ids.
 */
export function opsBookingView(
  b: BookingRow,
  x: {
    place: MeetingPlaceRow;
    proposal: ProposalRow;
    consents: readonly ConsentRow[];
    requesterRelation: boolean;
    now: Date;
    recipientName: string;
    companionAlias: string;
    decisions: readonly ConsentDecision[];
  },
) {
  return {
    booking_id: b.id,
    version: b.version,
    status: b.status,
    sub_stage: subStage(b, x.proposal, x.consents, x.requesterRelation, x.now),
    phase: b.status === 'confirmed' ? confirmedPhase(b, x.now) : null,
    start_local: b.start_local,
    duration_min: b.duration_min,
    category: x.proposal.category,
    place_type: x.proposal.place_type,
    area_code: x.proposal.area_code,
    venue_label_zh: x.place.label_party_zh,
    venue_label_en: x.place.label_party_en,
    recipient_display_name: x.recipientName,
    companion_alias: x.companionAlias,
    decisions_allowed: [...x.decisions],
  };
}
