// M07 Batch 2: the visit lifecycle and settlement engine (M07_PLAN.md §C, §D; AUTH-M07-B2).
//
// Transaction ownership. Every exported ENTRY POINT here is ONE `store.transactionStrict`
// (BEGIN IMMEDIATE): a refusal is rolled back, so it can never persist a write, and it never nests.
// The `…InTx` helpers never open a transaction; they assert one is open and throw on any failure so
// the caller's transaction rolls back whole. Dependencies are one-way: this module imports
// bookings.ts (the M06 in-transaction cores for the delegated pre-visit paths) and proposals.ts;
// neither imports this module.
//
// Write order inside every mutation (§D.3):
//   1. re-read booking, visit, binding, dispute, blocking incidents; ONE effective time t (G1-D);
//   2. domain gate: authorization (non-party → the M06 404), strict body, exact replay, settled/closed,
//      version, transition, capability, time gate, blockers;
//   3. arrival-consent row; 4. visit_settlements row (vst_cascade writes the money row and the terminal
//   visit in the same statement); 5. (pre-visit bases only, in bookings.ts) release → U5 → proposal;
//   6. visit insert/update, dispute or incident row; 7. order system close; 8. mock_notifications;
//   9. audit (ids and enums only); then the high-water mark, in the same transaction.
// A replay or refusal writes nothing at all (no notification, audit or high-water).
// Nothing here makes a real payment, notification, emergency call or any network request.
import { randomBytes } from 'node:crypto';
import { type BookingRow, OPERATOR_ACTOR } from '../domain/booking.ts';
import { canModerate } from '../domain/order-rules.ts';
import { canUseConfirmationContext } from '../domain/recipients.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import {
  AUTO,
  canBlock,
  canFile,
  DISPUTE_REASONS,
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  type IncidentReporterRole,
  sweepOutcome,
  type AuthorityFacts,
  type BookingAuthorityRow,
  type DisputeRow,
  type NotificationType,
  type SettlementRow,
  type VisitAction,
  type VisitBoundBasis,
  type VisitPhaseState,
  type VisitRow,
  type VisitState,
  isClosingReplay,
  outcomeOf,
  parseVisitBody,
  REL,
  REL_ACTOR,
  RCPT,
  effectiveStatus,
  timePoints,
  visitActionsFor,
  reviewDeadlineFor,
  revocationOutcome,
  timeGate,
  transition,
  versionDecision,
  compareIncidentItems,
  compareReviewVisits,
  INCIDENT_ID_RE,
  incidentActions,
  incidentTransition,
  isModeratorReplay,
  MODERATOR_ACTION_OF,
  MODERATOR_OUTCOMES,
  moderatorVisitActions,
  moneyIndicator,
  URGENT_DEMO_NOTICE,
  type IncidentAction,
  type IncidentRow,
  type ModeratorOutcome,
} from '../domain/visits.ts';
import { applyManagerRevocationInTx, cancelConfirmedForEmergencyInTx, getBooking, progressFlags, type RevocationHooks, withdrawConfirmedPreVisitInTx } from './bookings.ts';
import { advanceClockInTx, effectiveTimeInTx, persistHighWaterInTx, readDemoNow } from './clock.ts';
import type { Store } from './db.ts';
import { lapseUnbookedLiveProposalsForOrderInTx } from './proposals.ts';
import { onIncidentFiledInTx, recomputeAllInTx, reliabilityScanInTx } from './enforcement.ts';
import { endOrphanPlansInTx } from './repeat.ts';
import { openReviewWindowInTx, releaseDueReviewsInTx } from './reviews.ts';

export type VisitOpError = { ok: false; error: string; field?: string };
export type VisitOpResult = { ok: true; bookingId: string; replay?: boolean; noop?: boolean; incidentId?: string } | VisitOpError;

/** The OPS recipient channel (accountless recipients only) and the OPS desk. */
export type OpsSession = { session: { operator: boolean; actingPersonaId: string | null } | null; config: { demoMode: boolean } };

const fail = (error: string, field?: string): VisitOpError => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const iso = (ms: number) => new Date(ms).toISOString();
const hex = () => randomBytes(8).toString('hex');
const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;
const SYSTEM_ACTOR = 'system';

// ---- Loading (read-only; always inside the caller's transaction) ---------------------------------

type Account = NonNullable<ReturnType<Store['getAccountState']>>;
export type VisitCtx = {
  booking: BookingRow;
  visit: VisitRow | null;
  binding: BookingAuthorityRow | null;
  facts: AuthorityFacts;
  recipientSelfAccountId: string | null;
  requesterCapable: boolean;
  companionCapable: boolean;
  settlement: SettlementRow | null;
  dispute: DisputeRow | null;
  blockingOpen: boolean;
  blockingTriaged: boolean;
  orderUpdatedAt: string | null;
};

function one<T>(store: Store, sql: string, ...args: (string | number)[]): T | null {
  const r = store.db.prepare(sql).get(...args);
  return r === undefined ? null : plain<T>(r);
}

export function loadVisitCtx(store: Store, bookingId: string): VisitCtx | undefined {
  const booking = getBooking(store, bookingId);
  if (!booking) return undefined;
  const recipient = store.getRecipient(booking.recipient_id);
  if (!recipient) return undefined;
  const binding = one<BookingAuthorityRow>(store, 'SELECT * FROM booking_authority WHERE booking_id = ?', booking.id);
  const auth = binding?.manager_auth_id ? store.listManagerAuths().find((m) => m.id === binding.manager_auth_id) : undefined;
  const requester = store.getAccountState(booking.requester_account_id);
  const companion = store.getAccountState(booking.companion_account_id);
  const proposal = store.getProposal(booking.proposal_id);
  const order = proposal?.origin === 'order' && proposal.order_id ? store.getOrder(proposal.order_id) : undefined;
  const blocking = store.db
    .prepare("SELECT status, count(*) AS n FROM incidents WHERE booking_id = ? AND blocking = 1 AND status IN ('open', 'triaged') GROUP BY status")
    .all(booking.id) as { status: string; n: number }[];
  return {
    booking,
    visit: one<VisitRow>(store, 'SELECT * FROM visits WHERE booking_id = ?', booking.id),
    binding,
    facts: {
      binding: binding ? { relation: binding.relation, manager_auth_id: binding.manager_auth_id } : null,
      boundAuthStatus: auth ? auth.status : null,
      boundManagerAccountId: auth ? auth.manager_account_id : null,
      recipientSelfAccountId: recipient.self_account_id,
    },
    recipientSelfAccountId: recipient.self_account_id,
    requesterCapable: requester !== undefined && capabilitiesOf(requester).requester,
    companionCapable: companion !== undefined && capabilitiesOf(companion).companion,
    settlement: one<SettlementRow>(store, 'SELECT * FROM visit_settlements WHERE booking_id = ?', booking.id),
    dispute: one<DisputeRow>(store, 'SELECT * FROM disputes WHERE booking_id = ?', booking.id),
    blockingOpen: blocking.some((x) => x.status === 'open'),
    blockingTriaged: blocking.some((x) => x.status === 'triaged'),
    orderUpdatedAt: order?.updated_at ?? null,
  };
}

/** The phase state of a CONFIRMED booking: `scheduled` when it has no visit row. */
const stateOf = (c: VisitCtx): VisitPhaseState => (c.visit ? c.visit.state : 'scheduled');
const versionOf = (c: VisitCtx) => c.visit?.version ?? 0;

/**
 * G1-D (AUTH-M07-B2 D-1): ONE effective time for the whole mutation. Floors: persisted high-water,
 * MAX(bookings.updated_at), and the timestamps this mutation must preserve or exceed (the visit's,
 * the booking's and, for the system close, the order's updated_at).
 */
function effectiveTime(store: Store, candidate: Date, c: VisitCtx): number {
  return effectiveTimeInTx(store, candidate.getTime(), [c.visit?.updated_at, c.booking.updated_at, c.orderUpdatedAt]);
}

function account(store: Store, id: string | null): Account | undefined {
  return id ? store.getAccountState(id) : undefined;
}

/** The currently authorized requester under the booking's ORIGINAL binding (REL), or null. */
function boundRequester(c: VisitCtx): string | null {
  if (!REL(c.facts)) return null;
  return c.facts.binding!.relation === 'self' ? c.recipientSelfAccountId : c.facts.boundManagerAccountId;
}

// ---- Effects (in-transaction only) -----------------------------------------------------------

function audit(store: Store, actor: string, operation: string, detail: Record<string, string | number | null>, t: number): void {
  store.appendAudit({ actor, operation, detail: JSON.stringify(detail), at: iso(t) });
}

/**
 * Simulated, structured, append-only notices (OD-M7-15; AUTH-M07-B2 privacy decision): only to the
 * eligible account-holding parties — the booking companion, the recipient's own account and the
 * currently authorized requester under the original binding — deduplicated, never to the acting
 * account itself, never to a revoked or generation-B manager or an accountless recipient. No D3,
 * identity or free text: the row carries only ids, an enum type and the time.
 */
function notifyInTx(store: Store, c: VisitCtx, type: NotificationType, t: number, actorKey: string): void {
  const ids = new Set<string>();
  for (const id of [c.booking.companion_account_id, c.recipientSelfAccountId, boundRequester(c)]) {
    if (id === null || id === actorKey) continue;
    if (store.getPersona(id)?.kind !== 'account') continue;
    ids.add(id);
  }
  const ins = store.db.prepare('INSERT INTO mock_notifications (id, account_id, booking_id, type, at) VALUES (?, ?, ?, ?, ?)');
  for (const id of [...ids].sort()) ins.run(`nt-${hex()}`, id, c.booking.id, type, iso(t));
}

function insertArrivalConsentInTx(store: Store, c: VisitCtx, decision: 'grant' | 'refuse' | 'withdraw', method: 'self_account' | 'operator_simulation', actor: string, t: number): void {
  const seq = (store.db.prepare('SELECT count(*) AS n FROM arrival_consents WHERE booking_id = ?').get(c.booking.id) as { n: number }).n + 1;
  store.db
    .prepare('INSERT INTO arrival_consents (id, booking_id, seq, decision, method, actor, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(`ac-${hex()}`, c.booking.id, seq, decision, method, actor, iso(t));
}

type VisitPatch = Partial<Pick<VisitRow, 'state' | 'checked_in_at' | 'checked_out_at' | 'review_deadline' | 'review_reason'>>;
function updateVisitInTx(store: Store, c: VisitCtx, patch: VisitPatch & { state: Exclude<VisitState, 'closed'> }, action: VisitAction | 'sweep' | 'revoke', actor: string, t: number): void {
  const v = c.visit!;
  const next = { ...v, ...patch };
  store.db
    .prepare(
      `UPDATE visits SET state = ?, version = ?, last_action = ?, last_actor = ?, checked_in_at = ?, checked_out_at = ?,
              review_deadline = ?, review_reason = ?, updated_at = ? WHERE booking_id = ?`,
    )
    .run(next.state, v.version + 1, action, actor, next.checked_in_at, next.checked_out_at, next.review_deadline, next.review_reason, iso(t), v.booking_id);
}

/**
 * §D.6 system-only order close (OD-M7-20). PRIVATE: its only caller is `closeVisitInTx` (N69).
 * Closes an order-origin order once EVERY confirmed booking on it has a closed visit. The accepted
 * `closeOrder` is unchanged. Booked proposals are excluded from the lapse and stay frozen.
 */
function systemCloseOrderForVisitInTx(store: Store, p: { bookingId: string; at: number }): 'closed' | 'none' {
  if (!store.db.isTransaction) throw new Error('systemCloseOrderForVisitInTx must run inside the caller\'s transaction');
  const b = getBooking(store, p.bookingId);
  const proposal = b ? store.getProposal(b.proposal_id) : undefined;
  if (!proposal || proposal.origin !== 'order' || !proposal.order_id) return 'none';
  const order = store.getOrder(proposal.order_id);
  if (!order || (order.status !== 'published' && order.status !== 'held')) return 'none';
  const open = store.db
    .prepare(
      `SELECT count(*) AS n FROM bookings b JOIN proposals p ON p.id = b.proposal_id
       WHERE p.order_id = ? AND b.status = 'confirmed'
         AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.booking_id = b.id AND v.state = 'closed')`,
    )
    .get(order.id) as { n: number };
  if (open.n > 0) return 'none';
  store.db.prepare("UPDATE orders SET status = 'closed', revision = revision + 1, updated_at = ? WHERE id = ?").run(iso(p.at), order.id);
  store.db.prepare("UPDATE moderation_cases SET status = 'superseded' WHERE order_id = ? AND status = 'open'").run(order.id);
  lapseUnbookedLiveProposalsForOrderInTx(store, order.id, new Date(p.at));
  audit(store, SYSTEM_ACTOR, 'order_closed_by_system', { order_id: order.id, revision: order.revision + 1, from: order.status, booking_id: p.bookingId }, p.at);
  return 'closed';
}

/**
 * Closes a visit with its visit-bound settlement (§D.4): ONE INSERT into visit_settlements; vst_cascade
 * writes the money row and the terminal visit in the same statement, and every BEFORE guard fires
 * inside it. Then the system order close, the notices and the audit.
 *
 * Batch 3 (AUTH-M07-B3 §6, §D.5): `opts.afterSettlement` runs after the settlement (and its cascade)
 * and BEFORE the order close — the moderator's dispute resolution, which dp_update_guard only allows
 * once the matching moderator settlement exists. `opts.extraNotices` precede the outcome notice.
 */
type CloseOpts = { afterSettlement?: () => void; extraNotices?: readonly NotificationType[] };
function closeVisitInTx(store: Store, c: VisitCtx, basis: VisitBoundBasis, decidedBy: string, t: number, actorKey: string, opts: CloseOpts = {}): void {
  if (!store.db.isTransaction) throw new Error('closeVisitInTx must run inside the caller\'s transaction');
  const outcome = outcomeOf(basis);
  store.db
    .prepare('INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)')
    .run(c.booking.id, outcome, basis, decidedBy, iso(t));
  opts.afterSettlement?.();
  systemCloseOrderForVisitInTx(store, { bookingId: c.booking.id, at: t });
  for (const n of opts.extraNotices ?? []) notifyInTx(store, c, n, t, actorKey);
  notifyInTx(store, c, outcome === 'payout' ? (basis === 'requester_confirmed' ? 'visit_completed' : 'visit_settled') : 'visit_released', t, actorKey);
  audit(store, decidedBy === OPERATOR_ACTOR ? 'operator' : decidedBy, 'visit_closed', { booking_id: c.booking.id, basis, outcome }, t);
  // M10 (§C.3): an eligible close opens the review window for the account-holding parties that still read it.
  openReviewWindowInTx(store, c.booking.id, [c.booking.companion_account_id, c.recipientSelfAccountId, boundRequester(c)], t);
}

/**
 * M10 (§C.4, §C.3, §C.5): the work the accepted OPS sweep and clock advance additionally perform, at one effective
 * time t in the caller's transaction: release due reviews, the reliability scan, plans whose owner lost authority,
 * and the ledger recomputation.
 */
function m10SweepInTx(store: Store, t: number): void {
  const n = releaseDueReviewsInTx(store, t) + reliabilityScanInTx(store, t) + endOrphanPlansInTx(store, t) + recomputeAllInTx(store, t);
  if (n > 0) persistHighWaterInTx(store, t);
}

// ---- Entry-point scaffolding ------------------------------------------------------------------

type Who = { key: string; accountId: string | null; operator: boolean };
const accountWho = (a: Account): Who => ({ key: a.id, accountId: a.id, operator: false });
const OPS_WHO: Who = { key: OPERATOR_ACTOR, accountId: null, operator: true };

const ok = (c: VisitCtx, extra: Partial<Extract<VisitOpResult, { ok: true }>> = {}): VisitOpResult => ({ ok: true, bookingId: c.booking.id, ...extra });
const replay = (c: VisitCtx): VisitOpResult => ok(c, { replay: true, noop: true });

/** Commits the high-water mark with an actual M07 domain write (never on refusal or replay). */
function committed(store: Store, c: VisitCtx, t: number, extra: Partial<Extract<VisitOpResult, { ok: true }>> = {}): VisitOpResult {
  persistHighWaterInTx(store, t);
  return ok(c, extra);
}

const isRcpt = (who: Who, c: VisitCtx) => RCPT({ accountId: who.accountId, operatorContext: who.operator }, c.recipientSelfAccountId, c.booking.companion_account_id);

// ---- V1 arrive (companion; START) -----------------------------------------------------------------

export function arriveVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    // Companion identity alone does not authorize starting a visit: REL is required (404 otherwise).
    if (!c || c.booking.companion_account_id !== actor.id || !REL(c.facts)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    if (versionDecision(c.visit, body.expectedVersion, 'arrive', actor.id, 'arrived') === 'replay') return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
    if (transition(stateOf(c), 'arrive', { now: new Date(t), booking: c.booking }).kind !== 'visit') return fail('invalid_transition');
    if (!c.companionCapable) return fail('companion_not_eligible');
    if (!c.requesterCapable) return fail('requester_restricted');
    const g = timeGate('arrive', c.booking, c.visit, new Date(t));
    if (!g.ok) return fail(g.error);

    store.db
      .prepare(
        `INSERT INTO visits (booking_id, state, version, last_action, last_actor, arrived_at, created_at, updated_at)
         VALUES (?, 'arrived', 1, 'arrive', ?, ?, ?, ?)`,
      )
      .run(c.booking.id, actor.id, iso(t), iso(t), iso(t));
    notifyInTx(store, c, 'companion_arrived', t, actor.id);
    audit(store, actor.id, 'visit_arrived', { booking_id: c.booking.id }, t);
    return committed(store, c, t);
  });
}

// ---- V2 / V3 arrival decision (RCPT: the recipient's own account, or OPS for an accountless one) --

function arrivalDecisionCore(store: Store, who: Who, actorStatusActive: boolean, bookingId: string, body: { expectedVersion: number; decision: 'grant' | 'refuse' }, now: Date): VisitOpResult {
  const c = loadVisitCtx(store, bookingId);
  if (!c || !isRcpt(who, c)) return fail('not_found');
  const t = effectiveTime(store, now, c);
  const action: VisitAction = body.decision === 'grant' ? 'arrival_grant' : 'arrival_refuse';
  if (body.decision === 'grant' && versionDecision(c.visit, body.expectedVersion, 'arrival_grant', who.key, 'arrival_confirmed') === 'replay') return replay(c);
  if (body.decision === 'refuse' && isClosingReplay(c.visit, c.settlement, body.expectedVersion, 'arrival_refuse', who.key)) return replay(c);
  if (c.booking.status !== 'confirmed') return fail('invalid_transition');
  if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
  const tr = transition(stateOf(c), action, { now: new Date(t), booking: c.booking });
  if (tr.kind === 'refuse') return fail(tr.error);
  if (tr.kind !== 'visit' && tr.kind !== 'close') return fail('invalid_transition');
  // OD-M6-18 / §C.3: a restricted self-recipient may refuse or stop, never grant.
  if (body.decision === 'grant' && !who.operator && !actorStatusActive) return fail('recipient_not_eligible');
  const g = timeGate(action, c.booking, c.visit, new Date(t));
  if (!g.ok) return fail(g.error);

  const method = who.operator ? 'operator_simulation' : 'self_account';
  insertArrivalConsentInTx(store, c, body.decision, method, who.key, t);
  if (tr.kind === 'visit') {
    updateVisitInTx(store, c, { state: 'arrival_confirmed' }, 'arrival_grant', who.key, t);
    audit(store, who.operator ? 'operator' : who.key, 'visit_arrival_granted', { booking_id: c.booking.id, method }, t);
  } else {
    closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
    audit(store, who.operator ? 'operator' : who.key, 'visit_arrival_refused', { booking_id: c.booking.id, method }, t); // §D.3 step 9
  }
  return committed(store, c, t);
}

const ARRIVAL_FIELDS = [{ name: 'decision', allowed: ['grant', 'refuse'] }] as const;

export function arrivalDecisionSelf(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !isRcpt(accountWho(actor), c)) return fail('not_found');
    const body = parseVisitBody(p.input, ARRIVAL_FIELDS);
    if (!body.ok) return body;
    return arrivalDecisionCore(store, accountWho(actor), actor.status === 'active', p.bookingId, { expectedVersion: body.expectedVersion, decision: body.values.decision as 'grant' | 'refuse' }, p.now);
  });
}

/** OPS recipient channel: context (409) → body (400) → not_found (accountless recipients only). */
export function arrivalDecisionOps(store: Store, p: OpsSession & { input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    if (!canUseConfirmationContext(p.session, p.config)) return fail('confirmation_context_required');
    const body = parseVisitBody(p.input, ARRIVAL_FIELDS, { bookingId: true });
    if (!body.ok) return body;
    return arrivalDecisionCore(store, OPS_WHO, true, body.bookingId!, { expectedVersion: body.expectedVersion, decision: body.values.decision as 'grant' | 'refuse' }, p.now);
  });
}

// ---- V4 check-in (companion; START) -----------------------------------------------------------

export function checkInVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || c.booking.companion_account_id !== actor.id || !REL(c.facts)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    if (versionDecision(c.visit, body.expectedVersion, 'check_in', actor.id, 'in_progress') === 'replay') return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
    const tr = transition(stateOf(c), 'check_in', { now: new Date(t), booking: c.booking });
    if (tr.kind === 'refuse') return fail(tr.error);
    if (tr.kind !== 'visit') return fail('invalid_transition');
    if (!c.companionCapable) return fail('companion_not_eligible');
    if (!c.requesterCapable) return fail('requester_restricted');
    const g = timeGate('check_in', c.booking, c.visit, new Date(t));
    if (!g.ok) return fail(g.error);

    updateVisitInTx(store, c, { state: 'in_progress', checked_in_at: iso(t) }, 'check_in', actor.id, t);
    notifyInTx(store, c, 'visit_checked_in', t, actor.id);
    audit(store, actor.id, 'visit_checked_in', { booking_id: c.booking.id }, t);
    return committed(store, c, t);
  });
}

// ---- V5 check-out (booking companion, identity only; never moves money) ------------------------------

export function checkOutVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || c.booking.companion_account_id !== actor.id) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    for (const target of ['awaiting_review', 'needs_review'] as const) {
      if (versionDecision(c.visit, body.expectedVersion, 'check_out', actor.id, target) === 'replay') return replay(c);
    }
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
    const tr = transition(stateOf(c), 'check_out', { now: new Date(t), booking: c.booking, companionCapable: c.companionCapable });
    if (tr.kind === 'refuse') return fail(tr.error);
    if (tr.kind !== 'visit') return fail('invalid_transition');
    const g = timeGate('check_out', c.booking, c.visit, new Date(t));
    if (!g.ok) return fail(g.error);

    if (tr.to === 'awaiting_review') {
      updateVisitInTx(store, c, { state: 'awaiting_review', checked_out_at: iso(t), review_deadline: reviewDeadlineFor(new Date(t)).toISOString() }, 'check_out', actor.id, t);
      notifyInTx(store, c, 'visit_checked_out', t, actor.id);
    } else {
      // OD-M7-21: a restricted companion's check-out goes to needs_review (no review window, no payout).
      updateVisitInTx(store, c, { state: 'needs_review', checked_out_at: iso(t), review_reason: tr.reviewReason ?? 'companion_restricted' }, 'check_out', actor.id, t);
      notifyInTx(store, c, 'visit_needs_review', t, actor.id);
    }
    audit(store, actor.id, 'visit_checked_out', { booking_id: c.booking.id, to: tr.to }, t);
    return committed(store, c, t);
  });
}

// ---- V5L late check-out (administrative record; booking companion) -----------------------------------

export function lateCheckOutVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || c.booking.companion_account_id !== actor.id) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    if (versionDecision(c.visit, body.expectedVersion, 'late_check_out', actor.id, 'needs_review') === 'replay') return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
    const tr = transition(stateOf(c), 'late_check_out', { now: new Date(t), booking: c.booking, reviewReason: c.visit?.review_reason ?? null });
    if (tr.kind === 'refuse') return fail(tr.error);
    if (tr.kind !== 'visit' && tr.kind !== 'record_only') return fail('invalid_transition');
    const g = timeGate('late_check_out', c.booking, c.visit, new Date(t));
    if (!g.ok) return fail(g.error);

    if (tr.kind === 'record_only') {
      // D-5: an exact repeat of the record-only late check-out creates nothing (no record, audit or high-water).
      const exists = store.db.prepare("SELECT 1 FROM visit_late_records WHERE booking_id = ? AND kind = 'checkout_late' AND actor = ?").get(c.booking.id, actor.id);
      if (exists) return ok(c, { noop: true });
      store.db
        .prepare("INSERT INTO visit_late_records (id, booking_id, kind, actor, at) VALUES (?, ?, 'checkout_late', ?, ?)")
        .run(`lr-${hex()}`, c.booking.id, actor.id, iso(t));
      audit(store, actor.id, 'visit_late_checkout_recorded', { booking_id: c.booking.id }, t);
      return committed(store, c, t);
    }
    updateVisitInTx(store, c, { state: 'needs_review', checked_out_at: iso(t), review_reason: 'checkout_late' }, 'late_check_out', actor.id, t);
    notifyInTx(store, c, 'visit_needs_review', t, actor.id);
    audit(store, actor.id, 'visit_late_checkout', { booking_id: c.booking.id }, t);
    return committed(store, c, t);
  });
}

// ---- V6 confirm completion (CONFIRM) ------------------------------------------------------------

export function confirmVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !REL_ACTOR(actor.id, c.facts)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    if (isClosingReplay(c.visit, c.settlement, body.expectedVersion, 'confirm', actor.id)) return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (c.settlement) return fail('visit_settled');
    // §C.3 / N50: a restricted requester's confirmation is refused with 403 whatever the visit state.
    if (!capabilitiesOf(actor).requester) return fail('requester_restricted'); // 403 (OD-M7-10)
    // D-4: the §D.5 race code only for "confirm vs dispute" (the dispute committed first); otherwise the
    // ordinary stale_version (also for a future version).
    if (body.expectedVersion !== versionOf(c)) return fail(stateOf(c) === 'disputed' && body.expectedVersion < versionOf(c) ? 'visit_state_changed' : 'stale_version');
    if (stateOf(c) !== 'awaiting_review') return fail('invalid_transition');
    if (!c.companionCapable) return fail('payout_on_hold'); // 409 (OD-M7-21)
    if (c.dispute || c.blockingOpen || c.blockingTriaged) return fail('incident_open');

    closeVisitInTx(store, c, 'requester_confirmed', actor.id, t, actor.id);
    return committed(store, c, t);
  });
}

// ---- V11 companion no-show (requester with REL_ACTOR, or the OPS desk) --------------------------------

function noShowCore(store: Store, who: Who, c: VisitCtx, expectedVersion: number, now: Date): VisitOpResult {
  const t = effectiveTime(store, now, c);
  if (isClosingReplay(c.visit, c.settlement, expectedVersion, 'no_show', who.key)) return replay(c);
  if (c.booking.status !== 'confirmed') return fail('invalid_transition');
  if (expectedVersion !== versionOf(c)) return fail('stale_version');
  const tr = transition(stateOf(c), 'no_show', { now: new Date(t), booking: c.booking });
  if (tr.kind === 'refuse') return fail(tr.error);
  if (tr.kind !== 'close') return fail('invalid_transition');
  const g = timeGate('no_show', c.booking, c.visit, new Date(t));
  if (!g.ok) return fail(g.error);
  closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
  return committed(store, c, t);
}

export function noShowVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !REL_ACTOR(actor.id, c.facts)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    return noShowCore(store, accountWho(actor), c, body.expectedVersion, p.now);
  });
}

// ---- V12 recipient unavailable (booking companion, or the OPS desk) ------------------------------------

function unavailableCore(store: Store, who: Who, c: VisitCtx, expectedVersion: number, now: Date): VisitOpResult {
  const t = effectiveTime(store, now, c);
  if (isClosingReplay(c.visit, c.settlement, expectedVersion, 'recipient_unavailable', who.key)) return replay(c);
  if (c.booking.status !== 'confirmed') return fail('invalid_transition');
  if (expectedVersion !== versionOf(c)) return fail('stale_version');
  const tr = transition(stateOf(c), 'recipient_unavailable', { now: new Date(t), booking: c.booking });
  if (tr.kind === 'refuse') return fail(tr.error);
  if (tr.kind !== 'close') return fail('invalid_transition');
  const g = timeGate('recipient_unavailable', c.booking, c.visit, new Date(t));
  if (!g.ok) return fail(g.error);
  closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
  return committed(store, c, t);
}

export function unavailableVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || c.booking.companion_account_id !== actor.id) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    return unavailableCore(store, accountWho(actor), c, body.expectedVersion, p.now);
  });
}

/**
 * OPS desk V11/V12 (OD-B2-4): an operator session in demo mode, for any eligible booking, with an
 * explicit operator audit record. The route enforces the operator session; this re-checks it.
 */
export function deskVisitAction(store: Store, p: OpsSession & { action: 'no_show' | 'recipient_unavailable'; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    if (!p.session?.operator || !p.config.demoMode) return fail('not_found');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    return p.action === 'no_show' ? noShowCore(store, OPS_WHO, c, body.expectedVersion, p.now) : unavailableCore(store, OPS_WHO, c, body.expectedVersion, p.now);
  });
}

// ---- V7 dispute (DISPUTE = REL_ACTOR; capability NOT required) -------------------------------------

const DISPUTE_FIELDS = [{ name: 'reasonCode', allowed: DISPUTE_REASONS }] as const;

export function disputeVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !REL_ACTOR(actor.id, c.facts)) return fail('not_found');
    const body = parseVisitBody(p.input, DISPUTE_FIELDS);
    if (!body.ok) return body;
    const t = effectiveTime(store, p.now, c);
    if (versionDecision(c.visit, body.expectedVersion, 'dispute', actor.id, 'disputed') === 'replay') return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    // D-4 / §D.5 "confirm vs dispute": the loser gets visit_state_changed in both orderings.
    if (c.settlement) {
      if (c.settlement.basis === 'requester_confirmed' && body.expectedVersion < versionOf(c)) return fail('visit_state_changed');
      const g0 = timeGate('dispute', c.booking, c.visit, new Date(t));
      return fail(g0.ok ? 'visit_closed' : g0.error); // e.g. review_window_closed after an auto-settlement at D (N28/N29)
    }
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version');
    if (stateOf(c) !== 'awaiting_review') return fail(stateOf(c) === 'closed' ? 'visit_closed' : 'invalid_transition');
    const g = timeGate('dispute', c.booking, c.visit, new Date(t));
    if (!g.ok) return fail(g.error);

    updateVisitInTx(store, c, { state: 'disputed' }, 'dispute', actor.id, t);
    store.db
      .prepare("INSERT INTO disputes (booking_id, reason_code, status, resolution, opened_by, opened_at) VALUES (?, ?, 'open', NULL, ?, ?)")
      .run(c.booking.id, body.values.reasonCode!, actor.id, iso(t));
    notifyInTx(store, c, 'visit_disputed', t, actor.id);
    audit(store, actor.id, 'visit_disputed', { booking_id: c.booking.id, reason_code: body.values.reasonCode! }, t);
    return committed(store, c, t);
  });
}

// ---- V14 incident filing (canFile; `blocking` server-derived by canBlock) ----------------------------

/** M06 read access of the requester (A1-restored history included), the recipient's own account, or the companion. */
function canReadM06(store: Store, who: Who, c: VisitCtx, now: Date): boolean {
  if (who.accountId === null) return false;
  if (who.accountId === c.booking.companion_account_id) return true;
  if (c.recipientSelfAccountId !== null && who.accountId === c.recipientSelfAccountId) return true;
  if (who.accountId !== c.booking.requester_account_id) return false;
  const proposal = store.getProposal(c.booking.proposal_id);
  return proposal !== undefined && progressFlags(store, proposal, now).requesterRelation;
}

type IncidentAuth = { role: IncidentReporterRole; blocking: 0 | 1; settled: boolean };
/** canFile / canBlock (§C.3; OD-M7-31). Null = not permitted to file (the non-party 404). */
function incidentAuthority(store: Store, who: Who, c: VisitCtx, now: Date): IncidentAuth | null {
  const recipientChannel = isRcpt(who, c);
  const isCompanion = who.accountId !== null && who.accountId === c.booking.companion_account_id;
  const relActor = who.accountId !== null && REL_ACTOR(who.accountId, c.facts);
  const canRead = canReadM06(store, who, c, now);
  const settled = c.settlement !== null;
  if (!canFile({ canReadM06: canRead, recipientChannel, isCompanion, relActor, settled })) return null;
  const blocking = canBlock({ canReadM06: canRead, recipientChannel, isCompanion, relActor, settled }) ? 1 : 0;
  const role: IncidentReporterRole = recipientChannel
    ? who.operator
      ? 'operator_for_recipient'
      : 'recipient'
    : isCompanion
      ? 'companion'
      : relActor
        ? 'requester'
        : 'requester_history';
  // requester_history (generation B, unbound): never blocking (OD-M7-31; N94, N95).
  return { role, blocking: role === 'requester_history' ? 0 : (blocking as 0 | 1), settled };
}

function insertIncidentInTx(store: Store, c: VisitCtx, who: Who, a: IncidentAuth, category: string, severity: string, t: number): string {
  const id = `in-${hex()}`;
  store.db
    .prepare(
      `INSERT INTO incidents (id, booking_id, reporter_account_id, reporter_role, category, severity, status, blocking, post_settlement, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
    )
    .run(id, c.booking.id, who.key, a.role, category, severity, a.blocking, a.settled ? 1 : 0, iso(t), iso(t));
  notifyInTx(store, c, 'incident_filed', t, who.key);
  audit(store, who.operator ? 'operator' : who.key, 'incident_filed', { booking_id: c.booking.id, incident_id: id, category, severity, blocking: a.blocking, post_settlement: a.settled ? 1 : 0 }, t);
  onIncidentFiledInTx(store, id, t); // M10 Batch 2 (§Q.5): additive signal and review hook; no change to the incident
  return id;
}

const INCIDENT_FIELDS = [
  { name: 'category', allowed: INCIDENT_CATEGORIES },
  { name: 'severity', allowed: INCIDENT_SEVERITIES },
] as const;

/**
 * Append-only (D-5): every accepted submission is a new structured incident (no free text, no
 * client `blocking`). After settlement it is inert (post_settlement = 1, blocking = 0): no second
 * settlement, no reopening, no clawback.
 */
function fileParsed(store: Store, who: Who, c: VisitCtx, a: IncidentAuth, category: string, severity: string, now: Date): VisitOpResult {
  if (c.booking.status !== 'confirmed' && c.booking.status !== 'cancelled') return fail('invalid_transition');
  const t = effectiveTime(store, now, c);
  const id = insertIncidentInTx(store, c, who, a, category, severity, t);
  return committed(store, c, t, { incidentId: id });
}

export function fileIncident(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const who = accountWho(actor);
    const c = loadVisitCtx(store, p.bookingId);
    const a = c ? incidentAuthority(store, who, c, new Date(effectiveTime(store, p.now, c))) : null; // the effective time t (review I-2)
    if (!c || !a) return fail('not_found'); // authorization before the body (non-party 404 parity)
    const body = parseVisitBody(p.input, INCIDENT_FIELDS, { version: false });
    if (!body.ok) return body;
    return fileParsed(store, who, c, a, body.values.category!, body.values.severity!, p.now);
  });
}

/** OPS for an accountless recipient only: context (409) → body (400) → not_found. */
export function fileIncidentOps(store: Store, p: OpsSession & { input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    if (!canUseConfirmationContext(p.session, p.config)) return fail('confirmation_context_required');
    const body = parseVisitBody(p.input, INCIDENT_FIELDS, { version: false, bookingId: true });
    if (!body.ok) return body;
    const c = loadVisitCtx(store, body.bookingId!);
    const a = c ? incidentAuthority(store, OPS_WHO, c, new Date(effectiveTime(store, p.now, c))) : null; // the effective time t (review I-2)
    if (!c || !a) return fail('not_found');
    return fileParsed(store, OPS_WHO, c, a, body.values.category!, body.values.severity!, p.now);
  });
}

// ---- STOP (RCPT; never time-gated; D-3 safety-action version exception) ------------------------------

/**
 * D-3: STOP and V10 are evaluated against the CURRENT state even when the caller's (valid, non-
 * negative) expectedVersion is older; a future version is refused. Exact replay is checked first.
 */
function safetyVersionOk(c: VisitCtx, expectedVersion: number): boolean {
  return expectedVersion <= versionOf(c);
}

const latestArrival = (store: Store, bookingId: string) =>
  (store.db.prepare('SELECT decision, actor FROM arrival_consents WHERE booking_id = ? ORDER BY seq DESC LIMIT 1').get(bookingId) as { decision: string; actor: string } | undefined) ?? null;

function stopCore(store: Store, who: Who, bookingId: string, expectedVersion: number, now: Date): VisitOpResult {
  const c = loadVisitCtx(store, bookingId);
  if (!c || !isRcpt(who, c)) return fail('not_found');
  const t = effectiveTime(store, now, c);
  if (isClosingReplay(c.visit, c.settlement, expectedVersion, 'stop', who.key)) return replay(c);
  if (versionDecision(c.visit, expectedVersion, 'stop', who.key, 'needs_review') === 'replay') return replay(c);
  if (c.booking.status === 'cancelled') return fail('visit_closed'); // closed before any visit (pre-visit settlement)
  if (c.booking.status !== 'confirmed') return fail('invalid_transition');
  if (stateOf(c) === 'closed') return fail('visit_closed');
  if (!safetyVersionOk(c, expectedVersion)) return fail('stale_version');
  const tr = transition(stateOf(c), 'stop', { now: new Date(t), booking: c.booking });
  const method = who.operator ? 'operator_simulation' : 'self_account';
  const actorAudit = who.operator ? 'operator' : who.key;
  switch (tr.kind) {
    case 'refuse':
      return fail(tr.error);
    case 'delegate_m06': {
      // §C.4 STOP row 1 (N49): exactly the unchanged M06 withdrawal rows (no M07 notice, no high-water).
      const r = withdrawConfirmedPreVisitInTx(store, { bookingId: c.booking.id, method, actor: who.key, now: new Date(t) });
      return r.ok ? ok(c) : fail(r.error);
    }
    case 'close':
      if (c.visit) insertArrivalConsentInTx(store, c, 'withdraw', method, who.key, t);
      closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
      audit(store, actorAudit, 'visit_stopped', { booking_id: c.booking.id, method }, t); // §D.3 step 9
      return committed(store, c, t);
    case 'visit':
      insertArrivalConsentInTx(store, c, 'withdraw', method, who.key, t);
      updateVisitInTx(store, c, { state: 'needs_review', review_reason: tr.reviewReason! }, 'stop', who.key, t);
      notifyInTx(store, c, 'visit_needs_review', t, who.key);
      audit(store, actorAudit, 'visit_stopped', { booking_id: c.booking.id, method, review_reason: tr.reviewReason! }, t);
      return committed(store, c, t);
    case 'record_only': {
      // D-5: an exact repeat (the latest arrival decision is already this actor's withdraw) writes nothing.
      const last = latestArrival(store, c.booking.id);
      if (last && last.decision === 'withdraw' && last.actor === who.key) return ok(c, { noop: true });
      insertArrivalConsentInTx(store, c, 'withdraw', method, who.key, t);
      audit(store, actorAudit, 'visit_stop_recorded', { booking_id: c.booking.id, method }, t);
      return committed(store, c, t);
    }
  }
}

export function stopVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !isRcpt(accountWho(actor), c)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    return stopCore(store, accountWho(actor), p.bookingId, body.expectedVersion, p.now);
  });
}

export function stopVisitOps(store: Store, p: OpsSession & { input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    if (!canUseConfirmationContext(p.session, p.config)) return fail('confirmation_context_required');
    const body = parseVisitBody(p.input, [], { bookingId: true });
    if (!body.ok) return body;
    return stopCore(store, OPS_WHO, body.bookingId!, body.expectedVersion, p.now);
  });
}

// ---- V10 emergency (companion, RCPT or REL_ACTOR; never time-gated; no outbound call) -----------------

type EmergencyRole = 'companion' | 'recipient' | 'requester';
function emergencyRole(who: Who, c: VisitCtx): EmergencyRole | null {
  if (who.accountId !== null && who.accountId === c.booking.companion_account_id) return 'companion';
  if (isRcpt(who, c)) return 'recipient';
  if (who.accountId !== null && REL_ACTOR(who.accountId, c.facts)) return 'requester';
  return null;
}

function emergencyCore(store: Store, who: Who, bookingId: string, expectedVersion: number, now: Date): VisitOpResult {
  const c = loadVisitCtx(store, bookingId);
  const role = c ? emergencyRole(who, c) : null;
  if (!c || !role) return fail('not_found');
  const t = effectiveTime(store, now, c);
  if (isClosingReplay(c.visit, c.settlement, expectedVersion, 'emergency', who.key)) return replay(c);
  if (versionDecision(c.visit, expectedVersion, 'emergency', who.key, 'needs_review') === 'replay') return replay(c);
  // A pre-start emergency is durable and unique to V10 (emergency_prestart, decided by this actor).
  if (c.booking.status === 'cancelled' && c.settlement?.basis === 'emergency_prestart' && c.settlement.decided_by === who.key && expectedVersion === 0) return replay(c);
  if (c.booking.status !== 'confirmed' && c.booking.status !== 'cancelled') return fail('invalid_transition');
  if (!safetyVersionOk(c, expectedVersion)) return fail('stale_version');
  const st: VisitPhaseState = c.booking.status === 'cancelled' ? 'closed' : stateOf(c);
  if (st === 'closed' || st === 'awaiting_review' || st === 'disputed' || st === 'needs_review') {
    // §C.4 V10: in a review or closed state the emergency becomes an urgent structured incident (V14).
    const a = incidentAuthority(store, who, c, new Date(t));
    if (!a) return fail('not_found');
    const id = insertIncidentInTx(store, c, who, a, 'safety_concern', 'urgent', t);
    return committed(store, c, t, { incidentId: id });
  }
  const tr = transition(st, 'emergency', { now: new Date(t), booking: c.booking });
  const actorAudit = who.operator ? 'operator' : who.key;
  if (tr.kind === 'delegate_m06') {
    const r =
      role === 'recipient'
        ? withdrawConfirmedPreVisitInTx(store, { bookingId: c.booking.id, method: who.operator ? 'operator_simulation' : 'self_account', actor: who.key, now: new Date(t), emergency: { closureRole: who.operator ? 'operator' : 'recipient' } })
        : cancelConfirmedForEmergencyInTx(store, { bookingId: c.booking.id, party: role, actorId: who.key, now: new Date(t) });
    if (!r.ok) return fail(r.error);
    notifyInTx(store, c, 'booking_cancelled', t, who.key);
    audit(store, actorAudit, 'visit_emergency', { booking_id: c.booking.id, outcome: 'emergency_prestart' }, t);
    return committed(store, c, t);
  }
  if (tr.kind === 'close') {
    closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
    audit(store, actorAudit, 'visit_emergency', { booking_id: c.booking.id, outcome: tr.basis }, t); // §D.3 step 9
    return committed(store, c, t);
  }
  if (tr.kind === 'visit') {
    updateVisitInTx(store, c, { state: 'needs_review', review_reason: tr.reviewReason! }, 'emergency', who.key, t);
    notifyInTx(store, c, 'visit_needs_review', t, who.key);
    audit(store, actorAudit, 'visit_emergency', { booking_id: c.booking.id, outcome: tr.reviewReason! }, t);
    return committed(store, c, t);
  }
  return fail(tr.kind === 'refuse' ? tr.error : 'invalid_transition');
}

export function emergencyVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const actor = account(store, p.actorId);
    if (!actor) return fail('no_persona');
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || !emergencyRole(accountWho(actor), c)) return fail('not_found');
    const body = parseVisitBody(p.input);
    if (!body.ok) return body;
    return emergencyCore(store, accountWho(actor), p.bookingId, body.expectedVersion, p.now);
  });
}

export function emergencyVisitOps(store: Store, p: OpsSession & { input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    if (!canUseConfirmationContext(p.session, p.config)) return fail('confirmation_context_required');
    const body = parseVisitBody(p.input, [], { bookingId: true });
    if (!body.ok) return body;
    return emergencyCore(store, OPS_WHO, body.bookingId!, body.expectedVersion, p.now);
  });
}

// ---- V13 close-out sweep (OPS only; per booking; idempotent) ---------------------------------------

export type SweepOutcome = { booking_id: string; outcome: 'settled' | 'needs_review' | 'skipped'; reason: string };

/** One booking, one transaction. A booking with nothing due (or already settled) is a no-op. */
export function sweepOneBooking(store: Store, p: { bookingId: string; now: Date }): SweepOutcome {
  const r = store.transactionStrict<{ ok: true; out: SweepOutcome } | { ok: false; out: SweepOutcome }>(() => {
    const skip = (reason: string) => ({ ok: true as const, out: { booking_id: p.bookingId, outcome: 'skipped' as const, reason } });
    const c = loadVisitCtx(store, p.bookingId);
    if (!c || c.booking.status !== 'confirmed') return skip('not_applicable');
    if (c.settlement) return skip('visit_settled');
    const t = effectiveTime(store, p.now, c);
    const out = sweepOutcome({
      state: stateOf(c),
      now: new Date(t),
      booking: c.booking,
      visit: c.visit,
      auto: AUTO(c.facts, c.companionCapable),
      disputed: c.dispute !== null,
      blockingIncidentOpenOrTriaged: c.blockingOpen || c.blockingTriaged,
      authorityValid: REL(c.facts),
    });
    if (!out) return skip(stateOf(c) === 'awaiting_review' ? 'review_window_open' : 'not_due');
    if (out.kind === 'close') {
      closeVisitInTx(store, c, out.basis, SYSTEM_ACTOR, t, SYSTEM_ACTOR);
      persistHighWaterInTx(store, t);
      return { ok: true as const, out: { booking_id: c.booking.id, outcome: 'settled' as const, reason: out.basis } };
    }
    if (out.kind === 'visit') {
      updateVisitInTx(store, c, { state: 'needs_review', review_reason: out.reviewReason! }, 'sweep', SYSTEM_ACTOR, t);
      notifyInTx(store, c, 'visit_needs_review', t, SYSTEM_ACTOR);
      audit(store, SYSTEM_ACTOR, 'visit_swept', { booking_id: c.booking.id, review_reason: out.reviewReason! }, t);
      persistHighWaterInTx(store, t);
      return { ok: true as const, out: { booking_id: c.booking.id, outcome: 'needs_review' as const, reason: out.reviewReason! } };
    }
    return skip('not_due');
  });
  return r.out;
}

/**
 * OPS sweep (V13; AT-27 D-6): every confirmed, unsettled booking, or ONE booking when `bookingId` is
 * given. A targeted sweep runs exactly the same per-booking implementation: it adds no eligibility,
 * bypasses no deadline, incident, dispute, restriction or binding rule, and is a harmless no-op once
 * the booking is settled. The route enforces the operator session and DEMO_MODE.
 */
export function sweepVisits(store: Store, p: { input: unknown; now: Date }): { ok: true; results: SweepOutcome[] } | VisitOpError {
  // Strict body: exactly {} (sweep everything) or exactly {bookingId} (one booking).
  const isEmpty = typeof p.input === 'object' && p.input !== null && !Array.isArray(p.input) && Object.keys(p.input).length === 0;
  let target: string | null = null;
  if (!isEmpty) {
    const body = parseVisitBody(p.input, [], { version: false, bookingId: true });
    if (!body.ok) return body;
    target = body.bookingId;
  }
  if (target !== null && !getBooking(store, target)) return fail('not_found');
  const ids = target !== null
    ? [target]
    : (store.db
        .prepare("SELECT id FROM bookings WHERE status = 'confirmed' AND id NOT IN (SELECT booking_id FROM visit_settlements) ORDER BY start_min, id")
        .all() as { id: string }[]).map((r) => r.id);
  const results = ids.map((id) => sweepOneBooking(store, { bookingId: id, now: p.now }));
  store.transaction(() => m10SweepInTx(store, effectiveTimeInTx(store, p.now.getTime())));
  return { ok: true, results };
}

// ---- RV: the composed revocation inside the EXISTING M02 transaction (§C.5; AUTH-M07-B2 §9) ----------

export type ComposedRevocationHooks = RevocationHooks & { afterVisitRevocation?: () => void };

/**
 * Revokes one ACTIVE manager authorization's effects, inside the caller's (M02) transaction. ONE
 * effective time t is computed first and used by both paths and by the caller for the authorization
 * row. The paths are mutually exclusive per booking:
 *   - M06 (accepted, unchanged): pending bookings, and confirmed bookings before S with NO visit row
 *     (void, or release → U5), the lapse audits and the proposal handling;
 *   - M07 (§C.5 table): only bookings BOUND to this authorization (generation-specific) that have a
 *     visit row or are scheduled at/after S: closed/authority_revoked with release, needs_review, or
 *     unchanged (review/closed states). A closed visit is never written again.
 * The manager being revoked receives no notice. Throws on any failure (the whole revocation rolls back).
 */
export function revokeAuthorityInTx(
  store: Store,
  p: { authorizationId: string; managerId: string; recipientId: string; now: Date; hooks?: ComposedRevocationHooks },
): { at: Date } {
  if (!store.db.isTransaction) throw new Error("revokeAuthorityInTx must run inside the caller's transaction");
  const bound = (store.db.prepare("SELECT booking_id FROM booking_authority WHERE relation = 'manager' AND manager_auth_id = ? ORDER BY booking_id").all(p.authorizationId) as { booking_id: string }[]).map((r) => r.booking_id);
  const ctxs = bound.map((id) => loadVisitCtx(store, id)).filter((c): c is VisitCtx => c !== undefined && c.booking.status === 'confirmed' && c.settlement === null);
  const t = effectiveTimeInTx(store, p.now.getTime(), ctxs.flatMap((c) => [c.visit?.updated_at, c.booking.updated_at, c.orderUpdatedAt]));
  const at = new Date(t);
  applyManagerRevocationInTx(store, { managerId: p.managerId, recipientId: p.recipientId, now: at, hooks: p.hooks, authorizationId: p.authorizationId });
  let wrote = false;
  for (const id of bound) {
    const c = loadVisitCtx(store, id); // re-read after the M06 path (which never touches a visited booking)
    if (!c || c.booking.status !== 'confirmed' || c.settlement) continue;
    // Post-revocation facts: the revoked manager is no longer an eligible notice recipient.
    c.facts = { ...c.facts, boundAuthStatus: 'revoked' };
    const out = revocationOutcome(c.visit ? c.visit.state : 'scheduled', c.booking, at);
    if (out.kind === 'close') {
      closeVisitInTx(store, c, out.basis, SYSTEM_ACTOR, t, SYSTEM_ACTOR);
      wrote = true;
    } else if (out.kind === 'visit') {
      updateVisitInTx(store, c, { state: 'needs_review', review_reason: out.reviewReason! }, 'revoke', SYSTEM_ACTOR, t);
      notifyInTx(store, c, 'visit_needs_review', t, SYSTEM_ACTOR);
      audit(store, SYSTEM_ACTOR, 'visit_authority_revoked', { booking_id: c.booking.id, review_reason: out.reviewReason! }, t);
      wrote = true;
    }
    // 'm06' (scheduled before S, no visit) was handled by the M06 path; 'none' leaves the visit unchanged.
  }
  p.hooks?.afterVisitRevocation?.();
  if (wrote) persistHighWaterInTx(store, t);
  return { at };
}

// ---- OPS read models and the OPS clock (AUTH-M07-B2 OD-B2-4) ------------------------------------------

/** The OPS projection of one booking's visit: ids, schedule and states only (no amount, no D3, no identity). */
export function opsVisitView(store: Store, bookingId: string, now: Date) {
  const c = loadVisitCtx(store, bookingId);
  if (!c) return undefined;
  const actions = visitActionsFor({
    booking: c.booking,
    visit: c.visit,
    settled: c.settlement !== null,
    hasCharge: true,
    hasRelease: false,
    hasPayout: false,
    disputed: c.dispute !== null,
    blockingOpenOrTriaged: c.blockingOpen || c.blockingTriaged,
    rel: REL(c.facts),
    requesterCapable: c.requesterCapable,
    companionCapable: c.companionCapable,
    actorRequesterCapable: false,
    actorActive: true,
    roles: { companion: false, rcpt: c.recipientSelfAccountId === null, relActor: false, canReadM06: false },
    now,
  });
  return {
    booking_id: c.booking.id,
    start_local: c.booking.start_local,
    duration_min: c.booking.duration_min,
    effective_status: effectiveStatus(c.booking, c.visit),
    visit_state: c.booking.status === 'confirmed' ? stateOf(c) : null,
    visit_version: versionOf(c),
    recipient_channel: c.recipientSelfAccountId === null ? ('operator_simulation' as const) : ('self_account' as const),
    // the recipient-channel actions OPS may take now (accountless recipients only)
    channel_actions: c.recipientSelfAccountId === null ? actions : [],
  };
}

/** Accountless recipients' confirmed, unsettled bookings (the OPS 到达确认模拟 list). */
export function opsArrivalItems(store: Store, now: Date) {
  const ids = (store.db
    .prepare(
      `SELECT b.id FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
       WHERE b.status = 'confirmed' AND r.self_account_id IS NULL
         AND b.id NOT IN (SELECT booking_id FROM visit_settlements) ORDER BY b.start_min, b.id`,
    )
    .all() as { id: string }[]).map((x) => x.id);
  return ids.flatMap((id) => {
    const v = opsVisitView(store, id, now);
    return v ? [v] : [];
  });
}

const ADVANCES: Record<string, number> = { '15m': 15 * 60_000, '1h': 3_600_000, '1d': 86_400_000 };

/**
 * OPS forward-only clock advance (§C.6): exactly {advance: '15m' | '1h' | '1d'} or exactly
 * {to: 'A' | 'S' | 'E' | 'G' | 'D', bookingId}. Every change is audited. 409 clock_not_forward when
 * the target is not strictly later than the current demo time.
 */
export function advanceDemoClock(store: Store, p: { wallMs: number; input: unknown }): { ok: true; demoMs: number } | VisitOpError {
  return store.transactionStrict<{ ok: true; demoMs: number } | VisitOpError>(() => {
    const x = p.input;
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return fail('invalid_field', 'body');
    const keys = Object.keys(x).sort().join(',');
    const o = x as Record<string, unknown>;
    let target: number;
    let detail: Record<string, string | number | null>;
    const current = readDemoNow(store, p.wallMs);
    if (keys === 'advance') {
      if (typeof o.advance !== 'string' || !Object.hasOwn(ADVANCES, o.advance)) return fail('invalid_field', 'advance');
      target = current + ADVANCES[o.advance]!;
      detail = { advance: o.advance };
    } else if (keys === 'bookingId,to') {
      if (typeof o.bookingId !== 'string' || !/^bk-[0-9a-f]{16}$/.test(o.bookingId)) return fail('invalid_field', 'bookingId');
      if (typeof o.to !== 'string' || !['A', 'S', 'E', 'G', 'D'].includes(o.to)) return fail('invalid_field', 'to');
      const c = loadVisitCtx(store, o.bookingId);
      if (!c) return fail('not_found');
      const tp = timePoints(c.booking, c.visit);
      const pick = { A: tp.A, S: tp.S, E: tp.E, G: tp.G, D: tp.D }[o.to as 'A' | 'S' | 'E' | 'G' | 'D'];
      if (pick === null) return fail('invalid_transition'); // no review deadline yet
      target = pick;
      detail = { to: o.to, booking_id: c.booking.id };
    } else {
      return fail('invalid_field', 'body');
    }
    const r = advanceClockInTx(store, p.wallMs, target);
    if (!r.ok) return fail('clock_not_forward');
    audit(store, 'operator', 'demo_clock_advanced', { ...detail, demo_time: iso(r.demoMs), offset_ms: r.demoMs - p.wallMs }, r.demoMs);
    m10SweepInTx(store, effectiveTimeInTx(store, r.demoMs));
    return { ok: true, demoMs: r.demoMs };
  });
}

// ==== Batch 3 (AUTH-M07-B3): moderator resolution (V8p/V8r), incident triage (V15), queue ============
//
// Authority: ONLY `canModerate` on the server-derived acting account (a stored moderator grant on an
// active, verified account), re-read inside every mutation transaction. The operator flag is never
// consulted. Every non-moderator (no persona, OPS-only, participant, restricted or ungranted account)
// receives the identical 404 BEFORE any record or body is examined (N35). A moderator who is a party
// to the booking (or the incident's reporter) gets 403 conflict_of_interest, as M03 does for a
// moderator's own order. Queue hints are never authority.

type ModeratorAccount = Account;
function moderatorOf(store: Store, actorId: string | null): ModeratorAccount | null {
  const a = account(store, actorId);
  return a && canModerate(a, store.listRoleGrants()) ? a : null;
}
/** The booking's parties (requester, companion, recipient's own account, bound manager). */
function isPartyTo(c: VisitCtx, accountId: string): boolean {
  return (
    accountId === c.booking.requester_account_id ||
    accountId === c.booking.companion_account_id ||
    accountId === c.recipientSelfAccountId ||
    accountId === c.facts.boundManagerAccountId
  );
}

const RESOLVE_FIELDS = [{ name: 'outcome', allowed: MODERATOR_OUTCOMES }] as const;

/**
 * V8p / V8r (§C.4, §C.10, §D.5): ONE transaction. Re-read authority and every fact; ONE effective time
 * (G1-D); strict body; exact moderator replay; settled/version/state; V8p only: no OPEN blocking
 * incident (a triaged one is allowed; COMP_CAP not required, OD-M7-28). Then the settlement (cascade:
 * money row + terminal visit) → dispute resolved (if one is open) → system order close → notices →
 * audit → high-water. Incident statuses are never changed by a settlement.
 */
export function moderatorResolveVisit(store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }): VisitOpResult {
  return store.transactionStrict<VisitOpResult>(() => {
    const mod = moderatorOf(store, p.actorId);
    if (!mod) return fail('not_found'); // N35: OPS, participants, restricted or ungranted accounts
    const c = loadVisitCtx(store, p.bookingId);
    if (!c) return fail('not_found');
    if (isPartyTo(c, mod.id)) return fail('conflict_of_interest');
    const body = parseVisitBody(p.input, RESOLVE_FIELDS);
    if (!body.ok) return body;
    const outcome = body.values.outcome as ModeratorOutcome;
    const t = effectiveTime(store, p.now, c);
    if (isModeratorReplay(c.visit, c.settlement, body.expectedVersion, outcome, mod.id)) return replay(c);
    if (c.booking.status !== 'confirmed') return fail('invalid_transition');
    if (c.settlement) return fail('visit_settled');
    if (body.expectedVersion !== versionOf(c)) return fail('stale_version'); // also a future version
    const tr = transition(stateOf(c), MODERATOR_ACTION_OF[outcome], { now: new Date(t), booking: c.booking });
    if (tr.kind === 'refuse') return fail(tr.error);
    if (tr.kind !== 'close') return fail('invalid_transition');
    if (outcome === 'payout' && c.blockingOpen) return fail('incident_open'); // N56: triage first
    const dispute = c.dispute && c.dispute.status === 'open' ? c.dispute : null;
    closeVisitInTx(store, c, tr.basis, mod.id, t, mod.id, {
      afterSettlement: dispute
        ? () => {
            store.db
              .prepare("UPDATE disputes SET status = 'resolved', resolution = ?, resolved_by = ?, resolved_at = ? WHERE booking_id = ? AND status = 'open'")
              .run(outcome, mod.id, iso(t), c.booking.id);
          }
        : undefined,
      extraNotices: dispute ? ['dispute_resolved'] : [],
    });
    audit(
      store,
      mod.id,
      'moderator_resolution',
      { booking_id: c.booking.id, outcome, basis: tr.basis, dispute: dispute ? 'resolved' : 'none', companion_restricted: outcome === 'payout' && !c.companionCapable ? 1 : 0 },
      t,
    );
    return committed(store, c, t);
  });
}

export type IncidentOpResult = { ok: true; incidentId: string; bookingId: string } | VisitOpError;

/**
 * V15 (§C.10): moderator triage (open → triaged) and close (triaged → closed) only. Body exactly {}.
 * Any other transition — repeat, reverse, reopen or direct open → closed — is 409 invalid_transition
 * with no write. Only status and updated_at change (identity immutable; inc_update_guard); the time
 * is never earlier than the incident's own updated_at. No money, visit or dispute change.
 */
export function moderatorIncidentAction(store: Store, p: { actorId: string | null; incidentId: string; action: IncidentAction; input: unknown; now: Date }): IncidentOpResult {
  return store.transactionStrict<IncidentOpResult>(() => {
    const mod = moderatorOf(store, p.actorId);
    if (!mod) return fail('not_found');
    if (!INCIDENT_ID_RE.test(p.incidentId)) return fail('not_found');
    const inc = one<IncidentRow>(store, 'SELECT * FROM incidents WHERE id = ?', p.incidentId);
    const c = inc ? loadVisitCtx(store, inc.booking_id) : undefined;
    if (!inc || !c) return fail('not_found');
    if (isPartyTo(c, mod.id) || inc.reporter_account_id === mod.id) return fail('conflict_of_interest');
    const body = parseVisitBody(p.input, [], { version: false });
    if (!body.ok) return body;
    const tr = incidentTransition(inc.status, p.action);
    if (!tr.ok) return fail(tr.error);
    const t = effectiveTimeInTx(store, p.now.getTime(), [inc.created_at, inc.updated_at]);
    store.db.prepare('UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?').run(tr.to, iso(t), inc.id);
    audit(store, mod.id, tr.to === 'triaged' ? 'incident_triaged' : 'incident_closed', { incident_id: inc.id, booking_id: inc.booking_id, from: inc.status, to: tr.to }, t);
    persistHighWaterInTx(store, t);
    return { ok: true, incidentId: inc.id, bookingId: inc.booking_id };
  });
}

// ---- Moderator queue and item projections (read-only; explicit allowlists) ---------------------

function moneyFacts(store: Store, bookingId: string) {
  const n = (sql: string) => (store.db.prepare(sql).get(bookingId) as { n: number }).n > 0;
  return {
    hasCharge: n("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'charge'"),
    hasRelease: n("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'"),
    hasPayout: n('SELECT count(*) AS n FROM mock_payouts WHERE booking_id = ?'),
  };
}
const settlementOutcome = (c: VisitCtx) => (c.settlement ? c.settlement.outcome : ('none' as const));
const hasUrgentIncident = (store: Store, bookingId: string) =>
  store.db.prepare("SELECT 1 FROM incidents WHERE booking_id = ? AND severity = 'urgent' AND status IN ('open', 'triaged')").get(bookingId) !== undefined;

/** The moderator projection of one booking's visit (any state). No D3, names, account ids or free text. */
function visitItemOf(store: Store, c: VisitCtx, moderatorId: string) {
  const conflict = isPartyTo(c, moderatorId);
  const blocking = store.db
    .prepare("SELECT status, count(*) AS n FROM incidents WHERE booking_id = ? AND blocking = 1 AND status IN ('open', 'triaged') GROUP BY status")
    .all(c.booking.id) as { status: string; n: number }[];
  const state = stateOf(c);
  const settled = c.settlement !== null;
  return {
    booking_id: c.booking.id,
    effective_status: effectiveStatus(c.booking, c.visit),
    visit_state: c.booking.status === 'confirmed' ? state : null,
    visit_version: versionOf(c),
    review_reason: c.visit?.review_reason ?? null,
    dispute: c.dispute ? { reason_code: c.dispute.reason_code, status: c.dispute.status, resolution: c.dispute.resolution } : null,
    blocking_incidents: { open: blocking.find((x) => x.status === 'open')?.n ?? 0, triaged: blocking.find((x) => x.status === 'triaged')?.n ?? 0 },
    settlement: settlementOutcome(c),
    money: moneyIndicator(moneyFacts(store, c.booking.id)),
    allowed_actions: c.booking.status === 'confirmed' ? moderatorVisitActions(state, { settled, blockingOpen: c.blockingOpen, conflict }) : [],
    payout_blocked_by: !conflict && !settled && c.blockingOpen && (state === 'disputed' || state === 'needs_review') ? ('incident_open' as const) : null,
    conflict_of_interest: conflict,
  };
}

/** The moderator projection of one incident. No reporter id, free text or audit data. */
function incidentItemOf(store: Store, inc: IncidentRow, c: VisitCtx, moderatorId: string) {
  const conflict = isPartyTo(c, moderatorId) || inc.reporter_account_id === moderatorId;
  return {
    incident_id: inc.id,
    booking_id: inc.booking_id,
    category: inc.category,
    severity: inc.severity,
    status: inc.status,
    blocking: inc.blocking === 1,
    post_settlement: inc.post_settlement === 1,
    reporter_role: inc.reporter_role,
    created_at: inc.created_at,
    updated_at: inc.updated_at,
    effective_status: effectiveStatus(c.booking, c.visit),
    settlement: settlementOutcome(c),
    allowed_actions: incidentActions(inc.status, conflict),
    demo_notice: inc.severity === 'urgent' ? URGENT_DEMO_NOTICE : null,
    conflict_of_interest: conflict,
  };
}
export type ModeratorVisitItem = ReturnType<typeof visitItemOf>;
export type ModeratorIncidentItem = ReturnType<typeof incidentItemOf>;

/** GET /api/mod/queue. Null = not a moderator (the route answers 404). Reads only. */
export function moderatorQueue(store: Store, actorId: string | null): { incidents: ModeratorIncidentItem[]; visits: ModeratorVisitItem[] } | null {
  const mod = moderatorOf(store, actorId);
  if (!mod) return null;
  const incidents = (store.db.prepare("SELECT * FROM incidents WHERE status IN ('open', 'triaged')").all() as IncidentRow[])
    .map((r) => plain<IncidentRow>(r))
    .sort(compareIncidentItems)
    .flatMap((inc) => {
      const c = loadVisitCtx(store, inc.booking_id);
      return c ? [incidentItemOf(store, inc, c, mod.id)] : [];
    });
  const review = store.db
    .prepare(
      `SELECT v.booking_id, v.updated_at FROM visits v JOIN bookings b ON b.id = v.booking_id
       WHERE b.status = 'confirmed' AND v.state IN ('disputed', 'needs_review')`,
    )
    .all() as { booking_id: string; updated_at: string }[];
  const visits = review
    .map((r) => ({ booking_id: r.booking_id, updated_at: r.updated_at, urgent: hasUrgentIncident(store, r.booking_id) }))
    .sort(compareReviewVisits)
    .flatMap((r) => {
      const c = loadVisitCtx(store, r.booking_id);
      return c ? [visitItemOf(store, c, mod.id)] : [];
    });
  return { incidents, visits };
}

/** One visit item for a moderator (after a resolution). Undefined = not a moderator or unknown booking. */
export function moderatorVisitItem(store: Store, actorId: string | null, bookingId: string): ModeratorVisitItem | undefined {
  const mod = moderatorOf(store, actorId);
  const c = mod ? loadVisitCtx(store, bookingId) : undefined;
  return mod && c ? visitItemOf(store, c, mod.id) : undefined;
}
/** One incident item for a moderator (after V15). */
export function moderatorIncidentItem(store: Store, actorId: string | null, incidentId: string): ModeratorIncidentItem | undefined {
  const mod = moderatorOf(store, actorId);
  if (!mod || !INCIDENT_ID_RE.test(incidentId)) return undefined;
  const inc = one<IncidentRow>(store, 'SELECT * FROM incidents WHERE id = ?', incidentId);
  const c = inc ? loadVisitCtx(store, inc.booking_id) : undefined;
  return inc && c ? incidentItemOf(store, inc, c, mod.id) : undefined;
}
