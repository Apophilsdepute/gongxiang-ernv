// M07 pure visit-lifecycle rules (M07_PLAN.md §B–§D; OD-M7-ALL; AUTH-M07-B1 T1).
//
// Pure functions only: no I/O, no clock (time is always passed in), no database. Batch 1 does not
// call these from any route or store write path; they define the approved rules that the
// fixture-v7 SQL guards mirror as defence in depth (§D.4 three-tier boundary) and that Batch 2
// will use. Every duration is an ILLUSTRATIVE classroom value (OD-M7-7; O-05/O-06 remain OPEN).
// Nothing here performs a real payment, notification, emergency call or consent (PR-039, PR-042).
import type { BookingRow } from './booking.ts';

// ---- Catalogs ------------------------------------------------------------------------------

export const VISIT_STATES = ['arrived', 'arrival_confirmed', 'in_progress', 'awaiting_review', 'disputed', 'needs_review', 'closed'] as const;
export type VisitState = (typeof VISIT_STATES)[number];
/** `scheduled` is derived (a confirmed booking without a visits row); it is never stored. */
export type VisitPhaseState = VisitState | 'scheduled';

export const VISIT_CLOSE_REASONS = [
  'completed',
  'auto_settled',
  'moderator_payout',
  'moderator_release',
  'arrival_refused',
  'recipient_stopped',
  'recipient_unavailable',
  'companion_no_show',
  'no_visit',
  'not_checked_in',
  'emergency_pre_checkin',
  'authority_revoked',
] as const;
export type VisitCloseReason = (typeof VISIT_CLOSE_REASONS)[number];

export const REVIEW_REASONS = [
  'emergency_after_checkin',
  'recipient_stopped',
  'recipient_objection',
  'authority_revoked',
  'authority_lapsed',
  'checkout_missing',
  'checkout_late',
  'companion_restricted',
  'incident_open',
] as const;
export type ReviewReason = (typeof REVIEW_REASONS)[number];

export const ARRIVAL_DECISIONS = ['grant', 'refuse', 'withdraw'] as const;
export type ArrivalDecision = (typeof ARRIVAL_DECISIONS)[number];

export const SETTLEMENT_OUTCOMES = ['release', 'payout'] as const;
export type SettlementOutcome = (typeof SETTLEMENT_OUTCOMES)[number];

/** Pre-visit bases: the trusted M06 transactional sequence (settlement → release → U5). */
export const PRE_VISIT_BASES = [
  'party_cancel_early',
  'party_cancel_late',
  'consent_withdrawn_prior',
  'authority_revoked_prestart',
  'emergency_prestart',
] as const;
/** Back-filled marker for every release that existed before fixture-v7 (never written at runtime). */
export const LEGACY_BASIS = 'm06_legacy' as const;
/** Visit-bound bases: statement-atomic through the vst_cascade trigger (OD-M7-27). */
export const VISIT_BOUND_BASES = [
  'requester_confirmed',
  'auto_window',
  'moderator_payout',
  'moderator_release',
  'arrival_refused',
  'recipient_stopped',
  'recipient_unavailable',
  'companion_no_show',
  'no_visit',
  'not_checked_in',
  'emergency_pre_checkin',
  'authority_revoked',
] as const;
export const SETTLEMENT_BASES = [...PRE_VISIT_BASES, LEGACY_BASIS, ...VISIT_BOUND_BASES] as const;
export type PreVisitBasis = (typeof PRE_VISIT_BASES)[number];
export type VisitBoundBasis = (typeof VISIT_BOUND_BASES)[number];
export type SettlementBasis = (typeof SETTLEMENT_BASES)[number];
export const PAYOUT_BASES = ['requester_confirmed', 'auto_window', 'moderator_payout'] as const;

/** §D.2: the close_reason each visit-bound basis maps to (identity except two). */
export const BASIS_CLOSE_REASON: Readonly<Record<VisitBoundBasis, VisitCloseReason>> = {
  requester_confirmed: 'completed',
  auto_window: 'auto_settled',
  moderator_payout: 'moderator_payout',
  moderator_release: 'moderator_release',
  arrival_refused: 'arrival_refused',
  recipient_stopped: 'recipient_stopped',
  recipient_unavailable: 'recipient_unavailable',
  companion_no_show: 'companion_no_show',
  no_visit: 'no_visit',
  not_checked_in: 'not_checked_in',
  emergency_pre_checkin: 'emergency_pre_checkin',
  authority_revoked: 'authority_revoked',
};

export const CLOSURE_TIMINGS = ['early', 'late'] as const;
export type ClosureTiming = (typeof CLOSURE_TIMINGS)[number];
export const CLOSURE_ROLES = ['requester', 'companion', 'recipient', 'operator'] as const;
export type ClosureRole = (typeof CLOSURE_ROLES)[number];

export const BINDING_RELATIONS = ['self', 'manager', 'unbound'] as const;
export type BindingRelation = (typeof BINDING_RELATIONS)[number];
export const BINDING_SOURCES = ['at_creation', 'v7_backfill'] as const;
export type BindingSource = (typeof BINDING_SOURCES)[number];

/** Structured catalogues (OD-M7-11: no free text). PROPOSED values pending owner vetting. */
export const DISPUTE_REASONS = ['service_not_provided', 'visit_shorter_than_agreed', 'conduct_concern', 'safety_concern', 'other'] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];
export const DISPUTE_STATUSES = ['open', 'resolved'] as const;
export const DISPUTE_RESOLUTIONS = ['payout', 'release'] as const;

export const INCIDENT_CATEGORIES = ['safety_concern', 'health_concern', 'conduct_concern', 'no_show', 'property_concern', 'other'] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];
export const INCIDENT_SEVERITIES = ['urgent', 'routine'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];
export const INCIDENT_STATUSES = ['open', 'triaged', 'closed'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
/**
 * `requester` = current bound authority (may block); `requester_history` = an A1/unbound reader
 * whose report is never blocking (OD-M7-31); `operator_for_recipient` = OPS for an accountless
 * recipient only.
 */
export const INCIDENT_REPORTER_ROLES = ['recipient', 'companion', 'requester', 'requester_history', 'operator_for_recipient'] as const;
export type IncidentReporterRole = (typeof INCIDENT_REPORTER_ROLES)[number];

export const NOTIFICATION_TYPES = [
  'companion_arrived',
  'visit_checked_in',
  'visit_checked_out',
  'visit_completed',
  'visit_settled',
  'visit_released',
  'visit_needs_review',
  'visit_disputed',
  'dispute_resolved',
  'incident_filed',
  'booking_cancelled',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const LATE_RECORD_KINDS = ['checkout_late'] as const;

export const ARRIVAL_CONSENT_ID_RE = /^ac-[0-9a-f]{16}$/;
export const PAYOUT_ID_RE = /^po-[0-9a-f]{16}$/;
export const INCIDENT_ID_RE = /^in-[0-9a-f]{16}$/;
export const LATE_RECORD_ID_RE = /^lr-[0-9a-f]{16}$/;
export const NOTIFICATION_ID_RE = /^nt-[0-9a-f]{16}$/;

// ---- Stored rows (trusted) -----------------------------------------------------------------

export type BookingAuthorityRow = {
  booking_id: string;
  relation: BindingRelation;
  manager_auth_id: string | null;
  source: BindingSource;
  bound_at: string;
};
export type VisitRow = {
  booking_id: string;
  state: VisitState;
  version: number;
  last_action: string;
  last_actor: string;
  arrived_at: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  review_deadline: string | null;
  review_reason: ReviewReason | null;
  closed_at: string | null;
  close_reason: VisitCloseReason | null;
  created_at: string;
  updated_at: string;
};
export type ArrivalConsentRow = {
  id: string;
  booking_id: string;
  seq: number;
  decision: ArrivalDecision;
  method: 'self_account' | 'operator_simulation';
  actor: string;
  at: string;
};
export type SettlementRow = { booking_id: string; outcome: SettlementOutcome; basis: SettlementBasis; decided_by: string; at: string };
export type PayoutRow = { booking_id: string; id: string; payee_account_id: string; amount_fen: number; basis: (typeof PAYOUT_BASES)[number]; at: string };
export type BookingClosureRow = { booking_id: string; timing: ClosureTiming; emergency: 0 | 1; by_role: ClosureRole; at: string };
export type DisputeRow = {
  booking_id: string;
  reason_code: DisputeReason;
  status: 'open' | 'resolved';
  resolution: 'payout' | 'release' | null;
  opened_by: string;
  opened_at: string;
  resolved_by: string | null;
  resolved_at: string | null;
};
export type IncidentRow = {
  id: string;
  booking_id: string;
  reporter_account_id: string;
  reporter_role: IncidentReporterRole;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  blocking: 0 | 1;
  post_settlement: 0 | 1;
  created_at: string;
  updated_at: string;
};
export type LateRecordRow = { id: string; booking_id: string; kind: (typeof LATE_RECORD_KINDS)[number]; actor: string; at: string };
export type NotificationRow = { id: string; account_id: string; booking_id: string; type: NotificationType; at: string };
export type DemoClockRow = { id: 1; offset_ms: number; high_water_ms: number };

// ---- Illustrative policy (OD-M7-7) ---------------------------------------------------------

/** ILLUSTRATIVE classroom values only (示例). Not validated policy; O-05 and O-06 remain OPEN. */
export const DEMO_POLICY = Object.freeze({
  illustrative: true,
  arrivalOpensBeforeStartMin: 30,
  noShowAfterStartMin: 30,
  unavailableAfterArrivalMin: 30,
  closeoutGraceAfterEndMin: 60,
  lateCancelThresholdMin: 24 * 60,
  reviewWindowMin: 24 * 60,
});

const MIN = 60_000;

/** Time points of a booking (epoch ms). `D` exists only once the visit has a review deadline. */
export function timePoints(b: Pick<BookingRow, 'start_min' | 'end_min'>, v?: Pick<VisitRow, 'arrived_at' | 'review_deadline'> | null) {
  const S = b.start_min * MIN;
  const E = b.end_min * MIN;
  return {
    A: S - DEMO_POLICY.arrivalOpensBeforeStartMin * MIN,
    S,
    S30: S + DEMO_POLICY.noShowAfterStartMin * MIN,
    E,
    G: E + DEMO_POLICY.closeoutGraceAfterEndMin * MIN,
    D: v?.review_deadline ? Date.parse(v.review_deadline) : null,
    unavailableFrom: v?.arrived_at ? Date.parse(v.arrived_at) + DEMO_POLICY.unavailableAfterArrivalMin * MIN : null,
  };
}

/** The review deadline D for a check-out at `checkedOutAt`. */
export const reviewDeadlineFor = (checkedOutAt: Date): Date => new Date(checkedOutAt.getTime() + DEMO_POLICY.reviewWindowMin * MIN);

/**
 * Party-cancellation timing (§B): early when at least 24 h before the start, else late. Compared at
 * WHOLE-SECOND precision, exactly as the SQL guard does (strftime('%s') truncates milliseconds), so the
 * domain and vst_insert_guard can never disagree inside the sub-second window at the boundary.
 */
export function cancelTiming(b: Pick<BookingRow, 'start_min'>, now: Date): ClosureTiming {
  const t = Math.floor(now.getTime() / 1000) * 1000;
  return b.start_min * MIN - t >= DEMO_POLICY.lateCancelThresholdMin * MIN ? 'early' : 'late';
}

// ---- Actions, time gates and transitions (§C.4, §C.7) ----------------------------------------

export const VISIT_ACTIONS = [
  'arrive',
  'arrival_grant',
  'arrival_refuse',
  'check_in',
  'check_out',
  'late_check_out',
  'confirm',
  'dispute',
  'moderator_payout',
  'moderator_release',
  'stop',
  'emergency',
  'no_show',
  'recipient_unavailable',
] as const;
export type VisitAction = (typeof VISIT_ACTIONS)[number];

export type GateError =
  | 'arrival_not_open'
  | 'visit_window_ended'
  | 'visit_closeout_pending'
  | 'no_show_too_early'
  | 'unavailable_too_early'
  | 'review_window_closed'
  | 'check_out_still_open';
export type Gate = { ok: true } | { ok: false; error: GateError };
const OK: Gate = { ok: true };
const no = (error: GateError): Gate => ({ ok: false, error });

/**
 * §C.7 time gates, evaluated against the server demo clock inside the write transaction. Windows are
 * half-open [start, end). STOP, emergency, arrival refusal, confirmation, moderator actions and
 * incident filing are NEVER time-gated (R2.1-1).
 */
export function timeGate(action: VisitAction, b: Pick<BookingRow, 'start_min' | 'end_min'>, v: Pick<VisitRow, 'arrived_at' | 'review_deadline'> | null, now: Date): Gate {
  const t = now.getTime();
  const p = timePoints(b, v);
  const startWindow = (from: number) => (t < from ? null : t < p.E ? OK : t < p.G ? no('visit_window_ended') : no('visit_closeout_pending'));
  switch (action) {
    case 'arrive':
      return t < p.A ? no('arrival_not_open') : startWindow(p.A)!;
    case 'arrival_grant':
    case 'check_in':
      return startWindow(Number.NEGATIVE_INFINITY)!;
    case 'check_out':
      return t < p.G ? OK : no('visit_closeout_pending');
    case 'late_check_out':
      return t >= p.G ? OK : no('check_out_still_open');
    case 'dispute':
      return p.D !== null && t < p.D ? OK : no('review_window_closed');
    case 'no_show':
      return t < p.S30 ? no('no_show_too_early') : t < p.G ? OK : no('visit_closeout_pending');
    case 'recipient_unavailable':
      return p.unavailableFrom === null || t < p.unavailableFrom ? no('unavailable_too_early') : t < p.G ? OK : no('visit_closeout_pending');
    case 'arrival_refuse':
    case 'stop':
    case 'emergency':
    case 'confirm':
    case 'moderator_payout':
    case 'moderator_release':
      return OK;
  }
}

/** What an action does from a state (pure; authorization and time are checked separately). */
export type TransitionResult =
  | { kind: 'visit'; to: Exclude<VisitState, 'closed'>; reviewReason?: ReviewReason }
  | { kind: 'close'; basis: VisitBoundBasis; closeReason: VisitCloseReason; outcome: SettlementOutcome }
  | { kind: 'record_only' }
  | { kind: 'delegate_m06'; path: 'withdrawal' | 'emergency_cancel' }
  | { kind: 'refuse'; error: 'visit_closed' | 'invalid_transition' };

const close = (basis: VisitBoundBasis): TransitionResult => ({ kind: 'close', basis, closeReason: BASIS_CLOSE_REASON[basis], outcome: outcomeOf(basis) });
const review = (reviewReason: ReviewReason): TransitionResult => ({ kind: 'visit', to: 'needs_review', reviewReason });
const invalid: TransitionResult = { kind: 'refuse', error: 'invalid_transition' };

/**
 * §C.4 transition matrix. `companionCapable` only matters for check-out (OD-M7-21). For the
 * scheduled state, `now` decides between the unchanged M06 path and the M07 path.
 */
export function transition(
  state: VisitPhaseState,
  action: VisitAction,
  ctx: { now: Date; booking: Pick<BookingRow, 'start_min' | 'end_min'>; companionCapable?: boolean; reviewReason?: ReviewReason | null },
): TransitionResult {
  const t = ctx.now.getTime();
  const S = ctx.booking.start_min * MIN;
  const E = ctx.booking.end_min * MIN;
  if (state === 'closed') return { kind: 'refuse', error: 'visit_closed' };
  switch (state) {
    case 'scheduled':
      if (action === 'arrive') return { kind: 'visit', to: 'arrived' };
      if (action === 'stop') return t < E ? { kind: 'delegate_m06', path: 'withdrawal' } : close('recipient_stopped');
      if (action === 'emergency') return t < S ? { kind: 'delegate_m06', path: 'emergency_cancel' } : close('emergency_pre_checkin');
      if (action === 'no_show') return close('companion_no_show');
      return invalid;
    case 'arrived':
      if (action === 'arrival_grant') return { kind: 'visit', to: 'arrival_confirmed' };
      if (action === 'arrival_refuse') return close('arrival_refused');
      if (action === 'stop') return close('recipient_stopped');
      if (action === 'emergency') return close('emergency_pre_checkin');
      if (action === 'recipient_unavailable') return close('recipient_unavailable');
      return invalid;
    case 'arrival_confirmed':
      if (action === 'check_in') return { kind: 'visit', to: 'in_progress' };
      if (action === 'stop') return close('recipient_stopped');
      if (action === 'emergency') return close('emergency_pre_checkin');
      return invalid;
    case 'in_progress':
      if (action === 'check_out') return ctx.companionCapable === false ? review('companion_restricted') : { kind: 'visit', to: 'awaiting_review' };
      if (action === 'late_check_out') return review('checkout_late');
      if (action === 'stop') return review('recipient_stopped');
      if (action === 'emergency') return review('emergency_after_checkin');
      return invalid;
    case 'awaiting_review':
      if (action === 'confirm') return close('requester_confirmed');
      if (action === 'dispute') return { kind: 'visit', to: 'disputed' };
      if (action === 'stop') return review('recipient_objection');
      return invalid;
    case 'disputed':
    case 'needs_review':
      if (action === 'moderator_payout') return close('moderator_payout');
      if (action === 'moderator_release') return close('moderator_release');
      if (action === 'stop') return { kind: 'record_only' };
      if (action === 'late_check_out' && state === 'needs_review' && ctx.reviewReason === 'checkout_missing') return { kind: 'record_only' };
      return invalid;
  }
}

/** §C.7 close-out sweep (V13) outcome for one booking, given its state and the demo time. */
export type SweepInput = {
  state: VisitPhaseState;
  now: Date;
  booking: Pick<BookingRow, 'start_min' | 'end_min'>;
  visit: Pick<VisitRow, 'arrived_at' | 'review_deadline'> | null;
  /** AUTO(b) = REL(b) ∧ COMP_CAP(companion). */
  auto: boolean;
  disputed: boolean;
  blockingIncidentOpenOrTriaged: boolean;
  /** Which part of AUTO failed (only used when `auto` is false). */
  authorityValid?: boolean;
};
export function sweepOutcome(x: SweepInput): TransitionResult | null {
  const t = x.now.getTime();
  const p = timePoints(x.booking, x.visit);
  if (x.state === 'awaiting_review') {
    if (p.D === null || t < p.D) return null;
    if (x.disputed) return null;
    if (x.blockingIncidentOpenOrTriaged) return review('incident_open');
    if (!x.auto) return review(x.authorityValid === false ? 'authority_lapsed' : 'companion_restricted');
    return close('auto_window');
  }
  if (t < p.G) return null;
  if (x.state === 'scheduled') return close('no_visit');
  if (x.state === 'arrived') return close('recipient_unavailable');
  if (x.state === 'arrival_confirmed') return close('not_checked_in');
  if (x.state === 'in_progress') return review('checkout_missing');
  return null;
}

/** RV (§C.5): what a manager revocation does to a confirmed booking's visit (Batch 2 behaviour). */
export function revocationOutcome(state: VisitPhaseState, b: Pick<BookingRow, 'start_min'>, now: Date): TransitionResult | { kind: 'm06' } | { kind: 'none' } {
  if (state === 'scheduled') return now.getTime() < b.start_min * MIN ? { kind: 'm06' } : close('authority_revoked');
  if (state === 'arrived' || state === 'arrival_confirmed') return close('authority_revoked');
  if (state === 'in_progress') return review('authority_revoked');
  if (state === 'awaiting_review') return review('authority_lapsed');
  return { kind: 'none' };
}

// ---- Settlement bases ----------------------------------------------------------------------

export const outcomeOf = (basis: SettlementBasis): SettlementOutcome => ((PAYOUT_BASES as readonly string[]).includes(basis) ? 'payout' : 'release');
export const isPreVisitBasis = (basis: string): basis is PreVisitBasis => (PRE_VISIT_BASES as readonly string[]).includes(basis);
export const isVisitBoundBasis = (basis: string): basis is VisitBoundBasis => (VISIT_BOUND_BASES as readonly string[]).includes(basis);

/** The pre-visit basis for an M06 U5 cancellation (DV-8; §D.8). */
export function preVisitBasisFor(
  reason: 'requester_cancelled' | 'companion_cancelled' | 'consent_withdrawn' | 'manager_authority_revoked' | 'emergency',
  b: Pick<BookingRow, 'start_min'>,
  now: Date,
): PreVisitBasis {
  // 'emergency' (AUTH-M07-B2, additive): V10 before the start uses the emergency_prestart basis.
  if (reason === 'emergency') return 'emergency_prestart';
  if (reason === 'consent_withdrawn') return 'consent_withdrawn_prior';
  if (reason === 'manager_authority_revoked') return 'authority_revoked_prestart';
  return cancelTiming(b, now) === 'early' ? 'party_cancel_early' : 'party_cancel_late';
}

// ---- Authority, rights and reporting predicates (§C.3) --------------------------------------

export type AuthorityFacts = {
  binding: Pick<BookingAuthorityRow, 'relation' | 'manager_auth_id'> | null;
  /** Status of the BOUND authorization row (not of the manager's current one). */
  boundAuthStatus: 'pending' | 'active' | 'revoked' | null;
  boundManagerAccountId: string | null;
  recipientSelfAccountId: string | null;
};

/** REL(b): the booking's bound authority is still valid. `unbound` never is. */
export function REL(f: AuthorityFacts): boolean {
  if (!f.binding) return false;
  if (f.binding.relation === 'self') return true;
  if (f.binding.relation === 'manager') return f.binding.manager_auth_id !== null && f.boundAuthStatus === 'active';
  return false;
}

/** REL_ACTOR(a,b): REL(b) and `a` is the bound requester (the self account or the BOUND manager). */
export function REL_ACTOR(actorId: string, f: AuthorityFacts): boolean {
  if (!REL(f)) return false;
  if (f.binding!.relation === 'self') return f.recipientSelfAccountId !== null && actorId === f.recipientSelfAccountId;
  return f.boundManagerAccountId !== null && actorId === f.boundManagerAccountId;
}

export type Capabilities = { requesterCapable: boolean; companionCapable: boolean };

export const START = (f: AuthorityFacts, c: Capabilities) => REL(f) && c.requesterCapable && c.companionCapable;
export const DISPUTE = (actorId: string, f: AuthorityFacts) => REL_ACTOR(actorId, f);
/** CONFIRM: REQ_CAP is the ACTOR's own capability (a restricted requester may dispute, never confirm). */
export const CONFIRM = (actorId: string, f: AuthorityFacts, actorRequesterCapable: boolean, companionCapable: boolean) =>
  REL_ACTOR(actorId, f) && actorRequesterCapable && companionCapable;
export const AUTO = (f: AuthorityFacts, companionCapable: boolean) => REL(f) && companionCapable;

/** RCPT(a,b): the recipient channel; mutually exclusive; never the manager or the companion. */
export function RCPT(actor: { accountId: string | null; operatorContext: boolean }, recipientSelfAccountId: string | null, companionId: string): boolean {
  if (recipientSelfAccountId !== null) return !actor.operatorContext && actor.accountId === recipientSelfAccountId && actor.accountId !== companionId;
  return actor.operatorContext && actor.accountId === null;
}

export type ReportFacts = {
  /** M06 read access (includes A1-restored history reads). */
  canReadM06: boolean;
  recipientChannel: boolean;
  isCompanion: boolean;
  relActor: boolean;
  settled: boolean;
};
export const canFile = (r: ReportFacts) => r.canReadM06 || r.recipientChannel || r.isCompanion;
/** Server-derived; a client can never supply `blocking`. */
export const canBlock = (r: ReportFacts) => !r.settled && (r.recipientChannel || r.isCompanion || r.relActor);

// ---- Replay vs stale version (§C.4) ----------------------------------------------------------

export type VersionDecision = 'proceed' | 'replay' | 'stale';
/**
 * Replay (200, no write) ONLY for one exact repeat by the same actor of the same action that
 * produced the current state; every other mismatch is a stale version (409).
 */
export function versionDecision(
  v: Pick<VisitRow, 'version' | 'last_action' | 'last_actor' | 'state'> | null,
  expectedVersion: number,
  action: VisitAction,
  actor: string,
  target: VisitState,
): VersionDecision {
  const current = v?.version ?? 0;
  if (expectedVersion === current) return 'proceed';
  if (v && expectedVersion === v.version - 1 && v.last_action === action && v.last_actor === actor && v.state === target) return 'replay';
  return 'stale';
}

// ---- Effective status and money (§C.8) -------------------------------------------------------

export type EffectiveStatus =
  | 'pending'
  | 'void'
  | 'cancelled'
  | 'scheduled'
  | 'visit_active'
  | 'awaiting_review'
  | 'disputed'
  | 'needs_review'
  | `closed:${VisitCloseReason}`;
export function effectiveStatus(b: Pick<BookingRow, 'status'>, v: Pick<VisitRow, 'state' | 'close_reason'> | null): EffectiveStatus {
  if (b.status !== 'confirmed') return b.status;
  if (!v) return 'scheduled';
  if (v.state === 'arrived' || v.state === 'arrival_confirmed' || v.state === 'in_progress') return 'visit_active';
  if (v.state === 'closed') return `closed:${v.close_reason!}`;
  return v.state;
}

export type MoneyIndicator = 'none' | 'held' | 'released' | 'paid_out';
export function moneyIndicator(x: { hasCharge: boolean; hasRelease: boolean; hasPayout: boolean }): MoneyIndicator {
  if (x.hasPayout) return 'paid_out';
  if (x.hasRelease) return 'released';
  return x.hasCharge ? 'held' : 'none';
}

/** §C.9: D3 may be shown only while scheduled or visit_active (and the unchanged M06 gate holds). */
export const d3StateAllows = (s: EffectiveStatus) => s === 'scheduled' || s === 'visit_active';

// ---- Binding back-fill (§C.5; OD-M7-19) -------------------------------------------------------

export type AuthLike = { id: string; recipient_id: string; manager_account_id: string; effective_at: string | null; revoked_at: string | null };
/**
 * Deterministic v6→v7 binding: self when the requester is the recipient's own account; otherwise
 * the single authorization of that manager and recipient whose interval covers the booking's
 * creation (`effective_at ≤ created_at < revoked_at`); none or several → `unbound` (fail-safe).
 */
export function backfillBinding(
  b: Pick<BookingRow, 'id' | 'recipient_id' | 'requester_account_id' | 'created_at'>,
  recipientSelfAccountId: string | null,
  auths: readonly AuthLike[],
): Pick<BookingAuthorityRow, 'relation' | 'manager_auth_id'> {
  if (recipientSelfAccountId !== null && recipientSelfAccountId === b.requester_account_id) return { relation: 'self', manager_auth_id: null };
  const covering = auths.filter(
    (a) =>
      a.recipient_id === b.recipient_id &&
      a.manager_account_id === b.requester_account_id &&
      a.effective_at !== null &&
      a.effective_at <= b.created_at &&
      (a.revoked_at === null || b.created_at < a.revoked_at),
  );
  return covering.length === 1 ? { relation: 'manager', manager_auth_id: covering[0]!.id } : { relation: 'unbound', manager_auth_id: null };
}

// ---- Batch 2 additions (AUTH-M07-B2; additive only — the Batch 1 exports above are unchanged) ----

/** Strict visit-action bodies (400 invalid_field). `expectedVersion` is the VISIT version (0 = no visit row). */
export type VisitBodyFail = { ok: false; error: 'invalid_field'; field: string };
const vfail = (field: string): VisitBodyFail => ({ ok: false, error: 'invalid_field', field });
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const exactly = (o: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(o).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
export const isVersion = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;

export type VisitBodyField = { name: string; allowed: readonly string[] };
/**
 * Parses `{expectedVersion, ...fields}` exactly (no other key). Each field must be one of its allowed
 * enum values. A client can never supply `blocking`, `post_settlement`, an actor or a time.
 */
export function parseVisitBody(
  input: unknown,
  fields: readonly VisitBodyField[] = [],
  o: { version?: boolean; bookingId?: boolean } = {},
): ({ ok: true; expectedVersion: number; bookingId: string | null; values: Record<string, string> }) | VisitBodyFail {
  const withVersion = o.version !== false;
  const keys = [...(o.bookingId ? ['bookingId'] : []), ...(withVersion ? ['expectedVersion'] : []), ...fields.map((f) => f.name)];
  if (!isObj(input)) return vfail('body');
  for (const k of Object.keys(input)) if (!keys.includes(k)) return vfail(k === 'blocking' || k === 'post_settlement' ? k : 'body');
  if (!exactly(input, keys)) return vfail('body');
  let bookingId: string | null = null;
  if (o.bookingId) {
    if (typeof input.bookingId !== 'string' || !/^bk-[0-9a-f]{16}$/.test(input.bookingId)) return vfail('bookingId');
    bookingId = input.bookingId;
  }
  if (withVersion && !isVersion(input.expectedVersion)) return vfail('expectedVersion');
  const values: Record<string, string> = {};
  for (const f of fields) {
    const v = input[f.name];
    if (typeof v !== 'string' || !f.allowed.includes(v)) return vfail(f.name);
    values[f.name] = v;
  }
  return { ok: true, expectedVersion: withVersion ? (input.expectedVersion as number) : 0, bookingId, values };
}

/**
 * D-2 (AUTH-M07-B2): the visit-bound settlement bases that each CLOSING participant/OPS action can
 * produce. vst_cascade writes `last_action = 'settle'`, so a closing action's exact replay is
 * recognised through the immutable settlement record instead. Automatic (auto_window), moderator
 * and sweep-only bases are deliberately absent: they are never a participant replay.
 */
export const CLOSING_ACTION_BASES: Readonly<Partial<Record<VisitAction, readonly VisitBoundBasis[]>>> = {
  arrival_refuse: ['arrival_refused'],
  confirm: ['requester_confirmed'],
  stop: ['recipient_stopped'],
  emergency: ['emergency_pre_checkin'],
  no_show: ['companion_no_show'],
  recipient_unavailable: ['recipient_unavailable'],
};

/**
 * D-2 exact replay of a closing action: the visit is closed by a settlement whose basis belongs to
 * THIS action and maps to the visit's close_reason, decided by THIS server-derived actor, and the
 * caller's expectedVersion is exactly the predecessor version. (The caller must already have passed
 * the action's current authorization check.)
 */
export function isClosingReplay(
  v: Pick<VisitRow, 'state' | 'version' | 'close_reason'> | null,
  s: Pick<SettlementRow, 'basis' | 'decided_by'> | null,
  expectedVersion: number,
  action: VisitAction,
  actor: string,
): boolean {
  const bases = CLOSING_ACTION_BASES[action];
  if (!v || !s || !bases || v.state !== 'closed') return false;
  if (!(bases as readonly string[]).includes(s.basis)) return false;
  const basis = s.basis as VisitBoundBasis;
  return BASIS_CLOSE_REASON[basis] === v.close_reason && s.decided_by === actor && expectedVersion === v.version - 1;
}

// ---- Batch 2 projections (§C.8; AUTH-M07-B2): effective status, visit hints and money --------------

/** Visit actions a view may advertise (hints only; every write re-checks everything). */
export const VISIT_VIEW_ACTIONS = [
  'arrive',
  'arrival_grant',
  'arrival_refuse',
  'check_in',
  'check_out',
  'late_check_out',
  'confirm',
  'dispute',
  'stop',
  'emergency',
  'no_show',
  'recipient_unavailable',
  'file_incident',
] as const;
export type VisitViewAction = (typeof VISIT_VIEW_ACTIONS)[number];

/** The caller's M07 rights on one booking, derived server-side. */
export type VisitRoles = { companion: boolean; rcpt: boolean; relActor: boolean; canReadM06: boolean };

export type VisitViewInput = {
  booking: Pick<BookingRow, 'status' | 'start_min' | 'end_min'>;
  visit: Pick<VisitRow, 'state' | 'version' | 'close_reason' | 'arrived_at' | 'review_deadline' | 'review_reason'> | null;
  settled: boolean;
  hasCharge: boolean;
  hasRelease: boolean;
  hasPayout: boolean;
  disputed: boolean;
  blockingOpenOrTriaged: boolean;
  rel: boolean;
  requesterCapable: boolean;
  companionCapable: boolean;
  /** The caller's own capabilities: requester capability (V6) and active status (a restricted self-recipient never grants). */
  actorRequesterCapable: boolean;
  actorActive: boolean;
  roles: VisitRoles;
  now: Date;
};

/** The visit-window phase at `now` (a display hint; A/S/E/G per §B). */
export function visitPhase(b: Pick<BookingRow, 'start_min' | 'end_min'>, now: Date): 'before_arrival' | 'arrival_open' | 'visit_window' | 'closeout_grace' | 'after_grace' {
  const t = now.getTime();
  const p = timePoints(b);
  return t < p.A ? 'before_arrival' : t < p.S ? 'arrival_open' : t < p.E ? 'visit_window' : t < p.G ? 'closeout_grace' : 'after_grace';
}

/** §C.4/§C.7 action hints for one caller, mirroring the store's checks (no hint ever widens a right). */
export function visitActionsFor(x: VisitViewInput): VisitViewAction[] {
  const out: VisitViewAction[] = [];
  const r = x.roles;
  const confirmed = x.booking.status === 'confirmed';
  if (confirmed) {
    const state: VisitPhaseState = x.visit ? x.visit.state : 'scheduled';
    const can = (action: VisitAction, extra: { companionCapable?: boolean; reviewReason?: ReviewReason | null } = {}) => {
      const tr = transition(state, action, { now: x.now, booking: x.booking, ...extra });
      return tr.kind !== 'refuse' && !(tr.kind === 'delegate_m06' && action !== 'stop' && action !== 'emergency') && timeGate(action, x.booking, x.visit, x.now).ok;
    };
    const start = x.rel && x.requesterCapable && x.companionCapable;
    if (r.companion && start && can('arrive')) out.push('arrive');
    if (r.rcpt && x.actorActive && state === 'arrived' && can('arrival_grant')) out.push('arrival_grant');
    if (r.rcpt && state === 'arrived') out.push('arrival_refuse');
    if (r.companion && start && state === 'arrival_confirmed' && can('check_in')) out.push('check_in');
    if (r.companion && state === 'in_progress' && can('check_out', { companionCapable: x.companionCapable })) out.push('check_out');
    if (r.companion && ((state === 'in_progress' && can('late_check_out')) || (state === 'needs_review' && x.visit?.review_reason === 'checkout_missing'))) out.push('late_check_out');
    if (r.relActor && x.actorRequesterCapable && x.companionCapable && state === 'awaiting_review' && !x.settled && !x.disputed && !x.blockingOpenOrTriaged) out.push('confirm');
    if (r.relActor && state === 'awaiting_review' && can('dispute')) out.push('dispute');
    if (r.rcpt && state !== 'closed') out.push('stop');
    if (r.relActor && state === 'scheduled' && can('no_show')) out.push('no_show');
    if (r.companion && state === 'arrived' && can('recipient_unavailable')) out.push('recipient_unavailable');
  }
  if ((confirmed || x.booking.status === 'cancelled') && (r.companion || r.rcpt || r.relActor)) out.push('emergency');
  if ((confirmed || x.booking.status === 'cancelled') && (r.companion || r.rcpt || r.canReadM06)) out.push('file_incident');
  return VISIT_VIEW_ACTIONS.filter((a) => out.includes(a));
}

export type VisitView = {
  state: VisitPhaseState | null;
  version: number;
  phase: ReturnType<typeof visitPhase> | null;
  deadlines: { arrival_opens: string; start: string; end: string; closeout: string; review: string | null } | null;
  actions_allowed: VisitViewAction[];
};

/** The additive §C.8 fields of every booking view: effective_status, visit and the money indicator. */
export function m07ViewFields(x: VisitViewInput): { effective_status: EffectiveStatus; visit: VisitView; money: MoneyIndicator } {
  const confirmed = x.booking.status === 'confirmed';
  const p = timePoints(x.booking, x.visit);
  const isoOf = (ms: number) => new Date(ms).toISOString();
  return {
    effective_status: effectiveStatus(x.booking, x.visit),
    visit: {
      state: confirmed ? (x.visit ? x.visit.state : 'scheduled') : (x.visit?.state ?? null),
      version: x.visit?.version ?? 0,
      phase: confirmed ? visitPhase(x.booking, x.now) : null,
      deadlines: confirmed || x.visit ? { arrival_opens: isoOf(p.A), start: isoOf(p.S), end: isoOf(p.E), closeout: isoOf(p.G), review: p.D === null ? null : isoOf(p.D) } : null,
      actions_allowed: visitActionsFor(x),
    },
    money: moneyIndicator(x),
  };
}

/** Defaults for a view built without M07 facts (the accepted M06 unit tests): no visit, no M07 rights. */
export function defaultM07ViewFields(b: Pick<BookingRow, 'status' | 'start_min' | 'end_min'>, money: { hasCharge: boolean; hasRelease: boolean }, now: Date) {
  return m07ViewFields({
    booking: b,
    visit: null,
    settled: money.hasRelease,
    hasCharge: money.hasCharge,
    hasRelease: money.hasRelease,
    hasPayout: false,
    disputed: false,
    blockingOpenOrTriaged: false,
    rel: false,
    requesterCapable: false,
    companionCapable: false,
    actorRequesterCapable: false,
    actorActive: false,
    roles: { companion: false, rcpt: false, relActor: false, canReadM06: false },
    now,
  });
}

// ---- Batch 3 (AUTH-M07-B3): moderator resolution (V8p/V8r), incident triage (V15), queue ----------

/** V8p/V8r: the only two moderator dispositions (N36). No amount, payee or split is ever accepted. */
export const MODERATOR_OUTCOMES = ['payout', 'release'] as const;
export type ModeratorOutcome = (typeof MODERATOR_OUTCOMES)[number];
/** The visit action and the visit-bound settlement basis of each outcome (they share the name). */
export const MODERATOR_ACTION_OF = { payout: 'moderator_payout', release: 'moderator_release' } as const satisfies Record<ModeratorOutcome, VisitAction & VisitBoundBasis>;

/**
 * Exact moderator replay (AUTH-M07-B3 §7): the visit is closed by THIS outcome's moderator settlement,
 * decided by THIS server-derived moderator, with the matching close_reason, and expectedVersion is
 * exactly the predecessor version. (The caller must already have re-checked current moderator authority.)
 */
export function isModeratorReplay(
  v: Pick<VisitRow, 'state' | 'version' | 'close_reason'> | null,
  s: Pick<SettlementRow, 'basis' | 'decided_by'> | null,
  expectedVersion: number,
  outcome: ModeratorOutcome,
  moderatorId: string,
): boolean {
  if (!v || !s || v.state !== 'closed') return false;
  const basis = MODERATOR_ACTION_OF[outcome];
  return s.basis === basis && v.close_reason === BASIS_CLOSE_REASON[basis] && s.decided_by === moderatorId && expectedVersion === v.version - 1;
}

/** Moderator visit actions a queue item may advertise (hints only; every write re-checks everything). */
export function moderatorVisitActions(state: VisitPhaseState, x: { settled: boolean; blockingOpen: boolean; conflict: boolean }): ModeratorOutcome[] {
  if (x.conflict || x.settled || (state !== 'disputed' && state !== 'needs_review')) return [];
  return x.blockingOpen ? ['release'] : ['payout', 'release']; // §C.10: an OPEN blocking incident blocks payout only
}

/** V15: the approved application lifecycle open → triaged → closed (narrower than the SQL guard). */
export const INCIDENT_ACTIONS = ['triage', 'close'] as const;
export type IncidentAction = (typeof INCIDENT_ACTIONS)[number];
export function incidentTransition(status: IncidentStatus, action: IncidentAction): { ok: true; to: 'triaged' | 'closed' } | { ok: false; error: 'invalid_transition' } {
  if (action === 'triage' && status === 'open') return { ok: true, to: 'triaged' };
  if (action === 'close' && status === 'triaged') return { ok: true, to: 'closed' };
  return { ok: false, error: 'invalid_transition' }; // repeat, reverse, reopen and direct open → closed
}
export function incidentActions(status: IncidentStatus, conflict: boolean): IncidentAction[] {
  if (conflict) return [];
  return status === 'open' ? ['triage'] : status === 'triaged' ? ['close'] : [];
}

/** The static demo notice code for urgent incidents; Batch 4 renders the approved bilingual text. */
export const URGENT_DEMO_NOTICE = 'demo_no_emergency_contacted';

/** N37: urgent first, then open before triaged, then creation time, then id (deterministic). */
export function compareIncidentItems(
  a: Pick<IncidentRow, 'severity' | 'status' | 'created_at' | 'id'>,
  b: Pick<IncidentRow, 'severity' | 'status' | 'created_at' | 'id'>,
): number {
  const sev = (x: typeof a) => (x.severity === 'urgent' ? 0 : 1);
  const st = (x: typeof a) => (x.status === 'open' ? 0 : 1);
  return sev(a) - sev(b) || st(a) - st(b) || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
/** Review visits: those with an open/triaged urgent incident first, then visit updated_at, then booking id. */
export function compareReviewVisits(a: { urgent: boolean; updated_at: string; booking_id: string }, b: { urgent: boolean; updated_at: string; booking_id: string }): number {
  return Number(b.urgent) - Number(a.urgent) || (a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : 0) || (a.booking_id < b.booking_id ? -1 : a.booking_id > b.booking_id ? 1 : 0);
}
