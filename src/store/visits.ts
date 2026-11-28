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
import { canUseConfirmationContext } from '../domain/recipients.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import {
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
  reviewDeadlineFor,
  timeGate,
  transition,
  versionDecision,
} from '../domain/visits.ts';
import { getBooking } from './bookings.ts';
import { effectiveTimeInTx, persistHighWaterInTx } from './clock.ts';
import type { Store } from './db.ts';
import { lapseUnbookedLiveProposalsForOrderInTx } from './proposals.ts';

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
function updateVisitInTx(store: Store, c: VisitCtx, patch: VisitPatch & { state: Exclude<VisitState, 'closed'> }, action: VisitAction, actor: string, t: number): void {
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
 */
function closeVisitInTx(store: Store, c: VisitCtx, basis: VisitBoundBasis, decidedBy: string, t: number, actorKey: string): void {
  if (!store.db.isTransaction) throw new Error('closeVisitInTx must run inside the caller\'s transaction');
  const outcome = outcomeOf(basis);
  store.db
    .prepare('INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)')
    .run(c.booking.id, outcome, basis, decidedBy, iso(t));
  systemCloseOrderForVisitInTx(store, { bookingId: c.booking.id, at: t });
  notifyInTx(store, c, outcome === 'payout' ? (basis === 'requester_confirmed' ? 'visit_completed' : 'visit_settled') : 'visit_released', t, actorKey);
  audit(store, decidedBy === OPERATOR_ACTOR ? 'operator' : decidedBy, 'visit_closed', { booking_id: c.booking.id, basis, outcome }, t);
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
    audit(store, who.operator ? 'operator' : who.key, 'visit_arrival_refused', { booking_id: c.booking.id, method }, t);
    closeVisitInTx(store, c, tr.basis, who.key, t, who.key);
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
    // D-4: the §D.5 race code only for "confirm vs dispute" (the dispute committed first); otherwise the
    // ordinary stale_version (also for a future version).
    if (body.expectedVersion !== versionOf(c)) return fail(stateOf(c) === 'disputed' && body.expectedVersion < versionOf(c) ? 'visit_state_changed' : 'stale_version');
    if (stateOf(c) !== 'awaiting_review') return fail('invalid_transition');
    if (!capabilitiesOf(actor).requester) return fail('requester_restricted'); // 403 (OD-M7-10)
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
