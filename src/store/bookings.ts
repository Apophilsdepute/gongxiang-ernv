// Transactional booking engine (M06 T2; M06_PLAN.md §4–§8; OD-M6-1…18; C1–C4; AUTH-M06-B1).
//
// Every ENTRY POINT is ONE `store.transactionStrict` (BEGIN IMMEDIATE): a returned refusal is
// rolled back, so no refusal can persist a write (BC-2, B19), and it never nests. Inside it:
//   check  — read-only: actor, party/channel (identical not_found for non-parties), body,
//            version, actionability (bookingActionability / payDecision / rescheduleCheck).
//   apply  — no refusal branches; writes in the order the V6 triggers require (consent row →
//            ledger row → booking row → proposal), then audit events (ids and enums only).
// Stale pending rows are written as void ONLY inside a successful apply (lazy, BC-1).
//
// The revocation hook (OD-M6-9 Option B) is the exception: `applyManagerRevocationInTx` runs
// INSIDE the existing M02 revocation transaction, never opens one, and throws on any failure so
// the whole revocation rolls back (F3).
//
// M07 Batch 1 (IC-M7-1, DV-8; AUTH-M07-B1): every release is preceded IN THE SAME TRANSACTION by its
// pre-visit `visit_settlements` marker (the fixture-v7 ml_insert_guard and U5 require it); a party
// cancellation of a confirmed booking also records its `booking_closures` timing row; createBooking
// writes the immutable `booking_authority` binding. API contracts and visible behaviour are unchanged;
// in-window and post-window revocation keeps the accepted M06 behaviour (audit only).
// Nothing here performs a real payment, consent, address lookup or notification (PR-039, PR-042).
// No HTTP here. Since M06 Batch 2 (AUTH-M06-B2) these functions are called by routes/bookings.ts,
// routes/proposals.ts (booking-options, booking create, F02 summary) and routes/ops-m02.ts (OPS visit consent).
import { randomBytes } from 'node:crypto';
import {
  alwaysApprove,
  BOOKING_ID_RE,
  type BookingRow,
  type BookingWrite,
  bookingActionability,
  bookingRevocationPlan,
  type ConsentDecision,
  type ConsentMethod,
  type ConsentRow,
  confirmedPhase,
  consentChannel,
  effectivelyLive,
  isRecipientDecline,
  latestConsent,
  type LedgerRow,
  type MeetingPlaceRow,
  type MockPaymentAdapter,
  nextBookingWrite,
  OPERATOR_ACTOR,
  overlaps,
  parseCreateBookingBody,
  parseDecisionBody,
  parseOpsConsentBody,
  parseVersionBody,
  type ProgressFlags,
  type RevocationPlan,
  payDecision,
  progressReady,
  rescheduleCheck,
  staleReason,
  startMinOf,
  venueCompatible,
  CONSENT_DECISIONS,
  actionsFor,
  type BookingRoles,
  companionBookingView,
  opsBookingView,
  opsDecisionsFor,
  partyBookingView,
  rescheduleStateOf,
  selectSummaryBooking,
  subStage,
} from '../domain/booking.ts';
import type { AccountState } from '../domain/verification.ts';
import { PROPOSAL_ID_RE, type ProposalRow } from '../domain/negotiation.ts';
import { canUseConfirmationContext, relationTo } from '../domain/recipients.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import {
  cancelTiming,
  type ClosureRole,
  d3StateAllows,
  effectiveStatus,
  m07ViewFields,
  type PreVisitBasis,
  preVisitBasisFor,
  REL,
  REL_ACTOR,
  type VisitRow,
} from '../domain/visits.ts';
import type { Store } from './db.ts';
import { withWriteTime } from './clock.ts';
import { actionContext, endProposalBySystemInTx } from './proposals.ts';
import { BINDING_COLUMNS, BOOKING_COLUMNS, BOOKING_MUTABLE_COLUMNS, CLOSURE_COLUMNS, CONSENT_COLUMNS, LEDGER_COLUMNS, SETTLEMENT_COLUMNS } from './schema.ts';

export type BookingOpError = { ok: false; error: string; field?: string; existingId?: string };
export type BookingOpResult = { ok: true; booking: BookingRow; noop?: boolean; replay?: boolean } | BookingOpError;

/** Test-only fault-injection points (never set in production). Each may throw. */
export type BookingHooks = {
  afterLazyVoid?: () => void;
  afterConsentInsert?: () => void;
  afterChargeInsert?: () => void;
  afterReleaseInsert?: () => void;
  afterBookingWrite?: () => void;
  afterProposalWrite?: () => void;
};
export type RevocationHooks = { afterStep?: (step: 'voids' | 'cancels' | 'audits' | 'proposals') => void };

const fail = (error: string, field?: string): BookingOpError => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const iso = (d: Date) => d.toISOString();
const newId = (prefix: string) => `${prefix}-${randomBytes(8).toString('hex')}`;
const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

// ---- Trusted reads -------------------------------------------------------------------------

export function getBooking(store: Store, id: string): BookingRow | undefined {
  if (!BOOKING_ID_RE.test(id)) return undefined;
  const r = store.db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  return r === undefined ? undefined : plain<BookingRow>(r);
}
export function listBookingsForProposal(store: Store, proposalId: string): BookingRow[] {
  return store.db.prepare('SELECT * FROM bookings WHERE proposal_id = ? ORDER BY created_at, id').all(proposalId).map((r) => plain<BookingRow>(r));
}
export function listConsents(store: Store, bookingId: string): ConsentRow[] {
  return store.db.prepare('SELECT * FROM visit_consents WHERE booking_id = ? ORDER BY seq').all(bookingId).map((r) => plain<ConsentRow>(r));
}
export function listLedger(store: Store, bookingId: string): LedgerRow[] {
  return store.db.prepare('SELECT * FROM mock_ledger_entries WHERE booking_id = ? ORDER BY rowid').all(bookingId).map((r) => plain<LedgerRow>(r));
}
function chargeByKey(store: Store, key: string): LedgerRow | null {
  const r = store.db.prepare("SELECT * FROM mock_ledger_entries WHERE kind = 'charge' AND idempotency_key = ?").get(key);
  return r === undefined ? null : plain<LedgerRow>(r);
}
export function getMeetingPlace(store: Store, id: string): MeetingPlaceRow | undefined {
  const r = store.db.prepare('SELECT * FROM meeting_places WHERE id = ?').get(id);
  return r === undefined ? undefined : plain<MeetingPlaceRow>(r);
}
export function listMeetingPlaces(store: Store): MeetingPlaceRow[] {
  return store.db.prepare('SELECT * FROM meeting_places ORDER BY id').all().map((r) => plain<MeetingPlaceRow>(r));
}

function currentStart(store: Store, p: ProposalRow): string | undefined {
  return store.listRevisions(p.id).find((r) => r.revision_no === p.current_revision)?.start_local;
}

/** Progress flags for a proposal/booking, loaded inside the transaction (BC-1). */
export function progressFlags(store: Store, p: ProposalRow, now: Date): ProgressFlags {
  const recipient = store.getRecipient(p.recipient_id);
  const requester = store.getAccountState(p.requester_account_id);
  const companion = store.getAccountState(p.companion_account_id);
  const relation = recipient !== undefined && relationTo({ id: p.requester_account_id }, recipient, store.listManagerAuths()) !== null;
  return {
    requesterRelation: relation && requester !== undefined,
    requesterCapable: requester !== undefined && capabilitiesOf(requester).requester,
    companionCapable: companion !== undefined && capabilitiesOf(companion).companion,
    sourceAvailable: actionContext(store, 'requester', p, now)?.sourceAvailable ?? false,
  };
}

function overlapsConfirmed(store: Store, b: BookingRow): boolean {
  const rows = store.db
    .prepare("SELECT start_min, end_min FROM bookings WHERE id <> ? AND status = 'confirmed' AND (companion_account_id = ? OR recipient_id = ?)")
    .all(b.id, b.companion_account_id, b.recipient_id) as { start_min: number; end_min: number }[];
  return rows.some((o) => overlaps([b.start_min, b.end_min], [o.start_min, o.end_min]));
}

// ---- Low-level writes (apply phase only) ---------------------------------------------------

function insertRow(store: Store, table: string, cols: readonly string[], row: Record<string, unknown>): void {
  store.db
    .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...cols.map((c) => row[c] as string | number | null));
}

/** Writes a U1–U5 patch. Only mutable columns are ever named (B1). */
function writeBooking(store: Store, b: BookingRow, w: BookingWrite, now: Date): BookingRow {
  const next = nextBookingWrite(b, w, now);
  store.db
    .prepare(`UPDATE bookings SET ${BOOKING_MUTABLE_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .run(...BOOKING_MUTABLE_COLUMNS.map((c) => next[c] as string | number | null), b.id);
  return next;
}

function audit(store: Store, actor: string, operation: string, detail: Record<string, unknown>, now: Date): void {
  store.appendAudit({ actor, operation, detail: JSON.stringify(detail), at: iso(now) });
}

function insertConsent(store: Store, b: BookingRow, decision: ConsentDecision, method: ConsentMethod, actor: string, now: Date): void {
  const row: ConsentRow = {
    id: newId('vc'),
    booking_id: b.id,
    seq: b.consent_seq + 1,
    revision_no: b.revision_no,
    meeting_place_id: b.meeting_place_id,
    stage: 'prior',
    decision,
    method,
    actor,
    at: iso(now),
  };
  insertRow(store, 'visit_consents', CONSENT_COLUMNS, row);
}

/**
 * The ONLY writer of mock_ledger_entries. A charge carries its idempotency key; a release REQUIRES its
 * pre-visit settlement basis (IC-M7-1) and writes the `visit_settlements` marker first, as the
 * fixture-v7 triggers demand (settlement → release → booking U5).
 */
function insertLedger(store: Store, b: BookingRow, kind: 'charge', key: string, now: Date): void;
function insertLedger(store: Store, b: BookingRow, kind: 'release', key: null, now: Date, settlement: { basis: PreVisitBasis; decidedBy: string }): void;
function insertLedger(
  store: Store,
  b: BookingRow,
  kind: 'charge' | 'release',
  key: string | null,
  now: Date,
  settlement?: { basis: PreVisitBasis; decidedBy: string },
): void {
  if (kind === 'release') {
    if (!settlement) throw new Error('insertLedger: a release requires its settlement basis');
    insertRow(store, 'visit_settlements', SETTLEMENT_COLUMNS, {
      booking_id: b.id,
      outcome: 'release',
      basis: settlement.basis,
      decided_by: settlement.decidedBy,
      at: iso(now),
    });
  }
  const row: LedgerRow = {
    id: newId('ml'),
    booking_id: b.id,
    kind,
    amount_fen: b.amount_fen,
    payer_account_id: b.requester_account_id,
    idempotency_key: key,
    at: iso(now),
  };
  insertRow(store, 'mock_ledger_entries', LEDGER_COLUMNS, row);
}

/** Lazily voids every stale pending booking of the proposal (apply phase only). */
function voidStaleBookings(store: Store, p: ProposalRow, flags: ProgressFlags, now: Date): void {
  for (const b of listBookingsForProposal(store, p.id)) {
    if (b.status !== 'pending' || effectivelyLive(b, p, flags.requesterRelation, now)) continue;
    const reason = staleReason(b, p, now) ?? 'manager_authority_revoked';
    writeBooking(store, b, { kind: 'void', reason }, now);
    audit(store, 'system', 'booking_voided', { booking_id: b.id, reason }, now);
  }
}

// ---- Shared create checks (read-only; the exact Batch 1 order, also used by booking-options) --

type Rev = { revision_no: number; start_local: string; duration_min: number; price_fen: number };

/** Agreed revision, start in the future, counterparty and source available. */
function createChecksBeforeVenue(store: Store, proposal: ProposalRow, flags: ProgressFlags, now: Date): { ok: true; rev: Rev } | BookingOpError {
  const rev = store.listRevisions(proposal.id).find((r) => r.revision_no === proposal.current_revision);
  if (!rev || proposal.status !== 'agreed' || proposal.agreed_revision !== proposal.current_revision) return fail('booking_unavailable');
  if (startMinOf(rev.start_local) * 60000 <= now.getTime()) return fail('booking_unavailable');
  if (!flags.companionCapable || !flags.sourceAvailable) return fail('booking_unavailable');
  return { ok: true, rev };
}

/** No confirmed or live booking; Option D (rescheduleCheck). Null when creation may proceed. */
function createChecksAfterVenue(existing: BookingRow[], proposal: ProposalRow, flags: ProgressFlags, rev: Rev, now: Date): BookingOpError | null {
  if (existing.some((b) => b.status === 'confirmed')) return fail('booking_confirmed');
  const live = existing.find((b) => effectivelyLive(b, proposal, flags.requesterRelation, now));
  if (live) return { ok: false, error: 'booking_exists', existingId: live.id };
  const d = rescheduleCheck(existing, { revision_no: rev.revision_no, start_local: rev.start_local, duration_min: rev.duration_min });
  return d.ok ? null : fail(d.error);
}

// ---- Entry points --------------------------------------------------------------------------

type Ctx = { actorId: string | null; now: Date; hooks?: BookingHooks };

/**
 * Create a booking from an AGREED proposal at its agreed revision (requester only; OD-M6-1).
 * Refusals: 401 no_persona → 404 not_found (unknown or malformed proposal id, not the requester,
 * or no longer self/active manager) → 403 requester_not_eligible → 400 body → 409 stale_revision →
 * 409 booking_unavailable (not agreed / expired / counterparty or source unavailable) →
 * 400 invalid_field meetingPlaceId → 409 booking_confirmed / booking_exists → 409 Option D
 * (recipient_declined / reschedule_required / reschedule_used). All before any write.
 */
export function createBooking(store: Store, p: Ctx & { proposalId: string; input: unknown }): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    // Party and authority BEFORE the body (pre-acceptance review): a non-party gets the identical
    // not_found whatever the body and whether or not the proposal exists.
    const proposal = PROPOSAL_ID_RE.test(p.proposalId) ? store.getProposal(p.proposalId) : undefined;
    if (!proposal || proposal.requester_account_id !== actor.id) return fail('not_found');
    const flags = progressFlags(store, proposal, p.now);
    if (!flags.requesterRelation) return fail('not_found');
    if (!flags.requesterCapable) return fail('requester_not_eligible');
    const body = parseCreateBookingBody(p.input);
    if (!body.ok) return body;
    if (body.expectedRevision !== proposal.current_revision) return fail('stale_revision');
    const pre = createChecksBeforeVenue(store, proposal, flags, p.now);
    if (!pre.ok) return pre;
    const rev = pre.rev;
    const place = getMeetingPlace(store, body.meetingPlaceId);
    if (!place || !venueCompatible(place, proposal)) return fail('invalid_field', 'meetingPlaceId');

    const existing = listBookingsForProposal(store, proposal.id);
    const post = createChecksAfterVenue(existing, proposal, flags, rev, p.now);
    if (post) return post;

    // apply
    voidStaleBookings(store, proposal, flags, p.now);
    p.hooks?.afterLazyVoid?.();
    const at = iso(p.now);
    const start = startMinOf(rev.start_local);
    const row: BookingRow = {
      id: newId('bk'),
      proposal_id: proposal.id,
      revision_no: rev.revision_no,
      recipient_id: proposal.recipient_id,
      requester_account_id: proposal.requester_account_id,
      companion_account_id: proposal.companion_account_id,
      meeting_place_id: place.id,
      start_local: rev.start_local,
      start_min: start,
      end_min: start + rev.duration_min,
      duration_min: rev.duration_min,
      amount_fen: rev.price_fen,
      status: 'pending',
      end_reason: null,
      version: 1,
      consent_seq: 0,
      venue_accepted_at: null,
      venue_accepted_by: null,
      created_at: at,
      updated_at: at,
      confirmed_at: null,
      ended_at: null,
    };
    insertRow(store, 'bookings', BOOKING_COLUMNS, row);
    // M07 (§C.5, OD-M7-8): bind the booking to the authority that permits it NOW (immutable).
    const recipient = store.getRecipient(proposal.recipient_id)!;
    const bound =
      recipient.self_account_id === actor.id
        ? null
        : store.listManagerAuths().find((m) => m.status === 'active' && m.recipient_id === recipient.id && m.manager_account_id === actor.id);
    if (recipient.self_account_id !== actor.id && !bound) throw new Error('createBooking: no active authorization to bind');
    insertRow(store, 'booking_authority', BINDING_COLUMNS, {
      booking_id: row.id,
      relation: bound ? 'manager' : 'self',
      manager_auth_id: bound?.id ?? null,
      source: 'at_creation',
      bound_at: at,
    });
    audit(store, actor.id, 'booking_created', { booking_id: row.id, proposal_id: proposal.id, revision: row.revision_no, meeting_place_id: place.id }, p.now);
    return { ok: true, booking: row };
  });
}

/** Loads a booking with its proposal, consents and flags (read-only). */
function load(store: Store, bookingId: string, now: Date) {
  const booking = getBooking(store, bookingId);
  if (!booking) return undefined;
  const proposal = store.getProposal(booking.proposal_id);
  if (!proposal) return undefined;
  return { booking, proposal, consents: listConsents(store, booking.id), flags: progressFlags(store, proposal, now) };
}

/** Companion accepts or declines the proposed fictional venue (OD-M6-14; U1 / U3 venue_declined). */
export function decideVenue(store: Store, p: Ctx & { bookingId: string; input: unknown }): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    const l = load(store, p.bookingId, p.now);
    if (!l || l.booking.companion_account_id !== actor.id) return fail('not_found');
    const body = parseDecisionBody(p.input, ['accept', 'decline'] as const);
    if (!body.ok) return body;
    if (body.expectedVersion !== l.booking.version) return fail('stale_version');
    const a = bookingActionability({ ...l, now: p.now }, 'venue');
    if (!a.ok) return fail(a.error);

    const next =
      body.decision === 'accept'
        ? writeBooking(store, l.booking, { kind: 'venue_accept', companionId: actor.id }, p.now)
        : writeBooking(store, l.booking, { kind: 'void', reason: 'venue_declined' }, p.now);
    audit(store, actor.id, body.decision === 'accept' ? 'booking_venue_accepted' : 'booking_venue_declined', { booking_id: next.id }, p.now);
    return { ok: true, booking: next };
  });
}

/**
 * Applies a recipient-channel decision (shared by the own-account and OPS entry points).
 * Write order: consent row → (release) → booking → (proposal). Option D layer (b): the SECOND
 * recipient decline on a proposal ends the proposal in this same transaction; withdrawing a
 * CONFIRMED visit cancels it and ends the proposal under the cancellation rule.
 */
function applyConsentDecision(
  store: Store,
  l: NonNullable<ReturnType<typeof load>>,
  decision: ConsentDecision,
  method: ConsentMethod,
  actor: string,
  now: Date,
  hooks?: BookingHooks,
  m07?: { closureRole: ClosureRole },
): BookingRow {
  const b = l.booking;
  insertConsent(store, b, decision, method, actor, now);
  hooks?.afterConsentInsert?.();
  let next: BookingRow;
  let endProposal: 'recipient_declined_twice' | 'booking_cancelled' | null = null;
  if (decision === 'grant') {
    next = writeBooking(store, b, { kind: 'grant' }, now);
  } else if (b.status === 'confirmed') {
    insertLedger(store, b, 'release', null, now, { basis: preVisitBasisFor(m07 ? 'emergency' : 'consent_withdrawn', b, now), decidedBy: actor });
    hooks?.afterReleaseInsert?.();
    next = writeBooking(store, b, { kind: 'cancel', reason: 'consent_withdrawn' }, now);
    // M07 emergency before the start (V10, emergency_prestart): the closure row marks the emergency.
    if (m07) insertRow(store, 'booking_closures', CLOSURE_COLUMNS, { booking_id: b.id, timing: cancelTiming(b, now), emergency: 1, by_role: m07.closureRole, at: iso(now) });
    endProposal = 'booking_cancelled';
  } else {
    next = writeBooking(store, b, { kind: 'void', reason: decision === 'refuse' ? 'consent_refused' : 'consent_withdrawn' }, now);
    const declines = listBookingsForProposal(store, b.proposal_id).filter(isRecipientDecline).length;
    if (declines >= 2) endProposal = 'recipient_declined_twice';
  }
  hooks?.afterBookingWrite?.();
  const simulated = method === 'operator_simulation' ? { simulated_actor: 'recipient_visit_consent_simulation' } : {};
  audit(store, method === 'operator_simulation' ? 'operator' : actor, 'visit_consent_recorded', { booking_id: b.id, decision, method, seq: b.consent_seq + 1, ...simulated }, now);
  if (next.status !== 'pending') audit(store, 'system', next.status === 'void' ? 'booking_voided' : 'booking_cancelled', { booking_id: b.id, reason: next.end_reason }, now);
  if (endProposal !== null) {
    const t = endProposalBySystemInTx(store, b.proposal_id, endProposal, now);
    if (t !== 'none') hooks?.afterProposalWrite?.();
  }
  return next;
}

const CONSENT_RANK: Record<ConsentDecision, 'grant' | 'refuse' | 'withdraw'> = { grant: 'grant', refuse: 'refuse', withdraw: 'withdraw' };

/** Own-account consent (OD-M6-2): ONLY the recipient's own account, acting as itself. */
export function recordConsentSelf(store: Store, p: Ctx & { bookingId: string; input: unknown }): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    const l = load(store, p.bookingId, p.now);
    const recipient = l ? store.getRecipient(l.booking.recipient_id) : undefined;
    // Channels are mutually exclusive: an accountless recipient's booking is invisible here.
    if (!l || !recipient || consentChannel(recipient) !== 'self_account' || recipient.self_account_id !== actor.id) return fail('not_found');
    const body = parseDecisionBody(p.input, CONSENT_DECISIONS);
    if (!body.ok) return body;
    // OD-M6-18: a restricted recipient may refuse or withdraw, never grant.
    if (body.decision === 'grant' && actor.status !== 'active') return fail('recipient_not_eligible');
    if (body.expectedVersion !== l.booking.version) return fail('stale_version');
    const a = bookingActionability({ ...l, now: p.now }, CONSENT_RANK[body.decision]);
    if (!a.ok) return fail(a.error);
    if (hasVisit(store, l.booking.id)) return fail('visit_started'); // DV-2 (after every accepted M06 check)
    return { ok: true, booking: applyConsentDecision(store, l, body.decision, 'self_account', actor.id, p.now, p.hooks) };
  });
}

/**
 * OPS-simulated consent for an ACCOUNTLESS recipient only (OD-M6-2/3): an operator session in
 * demo mode with NO acting persona, re-checked inside the transaction. Bookings of recipients who
 * have their own account are not_found here (mutually exclusive channels).
 */
export function recordConsentOps(
  store: Store,
  p: { session: { operator: boolean; actingPersonaId: string | null } | null; config: { demoMode: boolean }; input: unknown; now: Date; hooks?: BookingHooks },
): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    if (!canUseConfirmationContext(p.session, p.config)) return fail('confirmation_context_required');
    const body = parseOpsConsentBody(p.input);
    if (!body.ok) return body;
    const l = load(store, body.bookingId, p.now);
    const recipient = l ? store.getRecipient(l.booking.recipient_id) : undefined;
    if (!l || !recipient || consentChannel(recipient) !== 'operator_simulation') return fail('not_found');
    if (body.expectedVersion !== l.booking.version) return fail('stale_version');
    const a = bookingActionability({ ...l, now: p.now }, CONSENT_RANK[body.decision]);
    if (!a.ok) return fail(a.error);
    if (hasVisit(store, l.booking.id)) return fail('visit_started'); // DV-2 (after every accepted M06 check)
    return { ok: true, booking: applyConsentDecision(store, l, body.decision, 'operator_simulation', OPERATOR_ACTOR, p.now, p.hooks) };
  });
}

/**
 * Mock payment (§5, C1): authority strictly before any idempotency-key lookup; one pure,
 * synchronous adapter call; then charge → U4 confirm in this one transaction. A decline returns a
 * refusal (rolled back, nothing written); an adapter exception throws (rolled back).
 */
export function payBooking(store: Store, p: Ctx & { bookingId: string; input: unknown; adapter?: MockPaymentAdapter }): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    const l = load(store, p.bookingId, p.now);
    const ledger = l ? listLedger(store, l.booking.id) : [];
    const decision = payDecision({
      actorId: actor.id,
      booking: l?.booking,
      payerRelation: l !== undefined && l.flags.requesterRelation,
      payerCapable: l !== undefined && l.flags.requesterCapable,
      input: p.input,
      keyCharge: (key) => chargeByKey(store, key), // lazy: only after P2–P5 (C1)
      bookingCharge: ledger.find((x) => x.kind === 'charge') ?? null,
      progressReady: l !== undefined && progressReady(l.booking, l.proposal, l.flags, p.now),
      latestDecision: l ? (latestConsent(l.consents)?.decision ?? null) : null,
      overlap: l !== undefined && overlapsConfirmed(store, l.booking),
    });
    if (!decision.ok) return fail(decision.error, decision.field);
    const b = l!.booking;
    if (decision.action === 'replay') return { ok: true, booking: b, replay: true, noop: true };
    const adapter = p.adapter ?? alwaysApprove;
    if (adapter({ bookingId: b.id, amountFen: b.amount_fen, payer: b.requester_account_id }) !== 'approved') return fail('mock_payment_declined');

    insertLedger(store, b, 'charge', decision.key, p.now);
    p.hooks?.afterChargeInsert?.();
    const next = writeBooking(store, b, { kind: 'confirm' }, p.now);
    audit(store, actor.id, 'mock_payment_charged', { booking_id: b.id, simulated: true }, p.now);
    audit(store, 'system', 'booking_confirmed', { booking_id: b.id, proposal_id: b.proposal_id }, p.now);
    return { ok: true, booking: next };
  });
}

/**
 * Party cancellation (OD-M6-10/17): the requester (still self/active manager) or the companion.
 * Pending → void (proposal untouched). Confirmed and before the start → release → cancelled →
 * proposal ended by the system. Confirmed at or after the start → 409 visit_started.
 */
export function cancelBooking(store: Store, p: Ctx & { bookingId: string; input: unknown }): BookingOpResult {
  return store.transactionStrict<BookingOpResult>(() => {
    p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1): one effective write time for this mutation
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    const l = load(store, p.bookingId, p.now);
    if (!l) return fail('not_found');
    const party =
      l.booking.requester_account_id === actor.id && l.flags.requesterRelation
        ? 'requester'
        : l.booking.companion_account_id === actor.id
          ? 'companion'
          : null;
    if (party === null) return fail('not_found');
    const body = parseVersionBody(p.input);
    if (!body.ok) return body;
    if (body.expectedVersion !== l.booking.version) return fail('stale_version');
    const a = bookingActionability({ ...l, now: p.now }, 'cancel');
    if (!a.ok) return fail(a.error);
    if (hasVisit(store, l.booking.id)) return fail('visit_started'); // DV-2 (after every accepted M06 check)

    const reason = party === 'requester' ? 'requester_cancelled' : 'companion_cancelled';
    let next: BookingRow;
    if (l.booking.status === 'confirmed') {
      next = cancelConfirmedCore(store, l.booking, { reason, actorId: actor.id, role: party, emergency: 0, now: p.now, hooks: p.hooks });
    } else {
      next = writeBooking(store, l.booking, { kind: 'void', reason }, p.now);
      audit(store, actor.id, 'booking_voided', { booking_id: next.id, reason }, p.now);
    }
    return { ok: true, booking: next };
  });
}

/**
 * The confirmed-booking party cancellation core (M06 B16; DV-8): release (with its pre-visit marker) →
 * U5 → closure timing row → audit → proposal ended by the system. Shared by `cancelBooking` and the
 * M07 emergency before the start (emergency_prestart, closure emergency = 1). In-transaction only.
 */
function cancelConfirmedCore(
  store: Store,
  b: BookingRow,
  x: { reason: 'requester_cancelled' | 'companion_cancelled'; emergency: 0 | 1; actorId: string; role: ClosureRole; now: Date; hooks?: BookingHooks },
): BookingRow {
  insertLedger(store, b, 'release', null, x.now, { basis: preVisitBasisFor(x.emergency === 1 ? 'emergency' : x.reason, b, x.now), decidedBy: x.actorId });
  x.hooks?.afterReleaseInsert?.();
  const next = writeBooking(store, b, { kind: 'cancel', reason: x.reason }, x.now);
  insertRow(store, 'booking_closures', CLOSURE_COLUMNS, { booking_id: next.id, timing: cancelTiming(b, x.now), emergency: x.emergency, by_role: x.role, at: iso(x.now) });
  audit(store, x.actorId, 'booking_cancelled', { booking_id: next.id, reason: x.reason }, x.now);
  endProposalBySystemInTx(store, b.proposal_id, 'booking_cancelled', x.now);
  return next;
}

// ---- M07 delegated pre-visit paths (AUTH-M07-B2; DV-8-style cores, no M06 API change) --------------

const hasVisitRow = (store: Store, bookingId: string) => store.db.prepare('SELECT 1 FROM visits WHERE booking_id = ?').get(bookingId) !== undefined;

/**
 * STOP before E with no visit (§C.4 STOP table, row 1; N49) and the recipient-channel emergency before
 * S (V10): the UNCHANGED M06 confirmed withdrawal (consent withdraw row → release → U5 → proposal), in
 * the caller's transaction. For the emergency the basis is emergency_prestart and the closure row is
 * written. The M06 actionability check runs exactly as for /consent; a refusal is returned unwritten.
 */
export function withdrawConfirmedPreVisitInTx(
  store: Store,
  p: { bookingId: string; method: ConsentMethod; actor: string; now: Date; emergency?: { closureRole: ClosureRole } },
): BookingOpResult {
  if (!store.db.isTransaction) throw new Error("withdrawConfirmedPreVisitInTx must run inside the caller's transaction");
  const l = load(store, p.bookingId, p.now);
  if (!l || l.booking.status !== 'confirmed' || hasVisitRow(store, l.booking.id)) return fail('invalid_transition');
  const a = bookingActionability({ ...l, now: p.now }, 'withdraw');
  if (!a.ok) return fail(a.error);
  const m07 = p.emergency ? { closureRole: p.emergency.closureRole } : undefined;
  return { ok: true, booking: applyConsentDecision(store, l, 'withdraw', p.method, p.actor, p.now, undefined, m07) };
}

/** V10 before S by a party (requester under REL, or the companion): the cancellation core with emergency_prestart. */
export function cancelConfirmedForEmergencyInTx(store: Store, p: { bookingId: string; party: 'requester' | 'companion'; actorId: string; now: Date }): BookingOpResult {
  if (!store.db.isTransaction) throw new Error("cancelConfirmedForEmergencyInTx must run inside the caller's transaction");
  const l = load(store, p.bookingId, p.now);
  if (!l || l.booking.status !== 'confirmed' || hasVisitRow(store, l.booking.id)) return fail('invalid_transition');
  const a = bookingActionability({ ...l, now: p.now }, 'cancel');
  if (!a.ok) return fail(a.error);
  const reason = p.party === 'requester' ? 'requester_cancelled' : 'companion_cancelled';
  return { ok: true, booking: cancelConfirmedCore(store, l.booking, { reason, actorId: p.actorId, role: p.party, emergency: 1, now: p.now }) };
}

/**
 * D3 gate (OD-M6-7): the fictional meeting detail, ONLY for the booking's companion, while the
 * booking is confirmed, the companion is eligible, the requester's authority is valid (a lapsed
 * or restricted requester suspends it) and before the scheduled end. Every refusal is the same
 * not_found. Read-only; exposed only by GET /api/bookings/:id/meeting-detail (routes/bookings.ts)
 * and never part of another projection.
 */
export function meetingDetail(
  store: Store,
  p: { actorId: string | null; bookingId: string; now: Date },
): { ok: true; detail_zh: string; detail_en: string; recipient_display_name: string } | BookingOpError {
  const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
  const l = actor ? load(store, p.bookingId, p.now) : undefined;
  if (!actor || !l) return fail('not_found');
  const b = l.booking;
  const ok =
    b.companion_account_id === actor.id &&
    b.status === 'confirmed' &&
    confirmedPhase(b, p.now) !== 'after_end' &&
    l.flags.companionCapable &&
    l.flags.requesterRelation &&
    l.flags.requesterCapable &&
    // M07 §C.9 (AUTH-M07-B2): the M06 gate is only NARROWED — D3 also needs scheduled / visit_active.
    d3StateAllows(effectiveStatus(b, m07Facts(store, b).visit));
  if (!ok) return fail('not_found');
  const place = getMeetingPlace(store, b.meeting_place_id);
  const recipient = store.getRecipient(b.recipient_id);
  const name = recipient ? store.getPersona(recipient.persona_id)?.display_name : undefined;
  if (!place || name === undefined) return fail('not_found');
  return { ok: true, detail_zh: place.detail_zh, detail_en: place.detail_en, recipient_display_name: name };
}

// ---- Manager revocation hook (OD-M6-9 Option B; F1, F3) ------------------------------------

/**
 * Applies the phase-aware revocation plan INSIDE the caller's (M02) transaction. Never opens a
 * transaction; no refusal branches; throws on any failure so the revocation rolls back whole.
 * Order: voids → (release → cancel) → lapse audits → proposals (system-withdrawn or lapsed
 * expired; terminal proposals untouched). Must be called BEFORE the authorization row is set to
 * revoked only for readability; correctness does not depend on it (all inputs are read first).
 */
export function applyManagerRevocationInTx(
  store: Store,
  p: { managerId: string; recipientId: string; now: Date; hooks?: RevocationHooks; authorizationId?: string },
): RevocationPlan {
  if (!store.db.isTransaction) throw new Error("applyManagerRevocationInTx must run inside the caller's transaction");
  p = withWriteTime(store, p); // M07 G1-D (AUTH-M07-B2 D-1)
  const proposals = (
    store.db.prepare('SELECT * FROM proposals WHERE requester_account_id = ? AND recipient_id = ? ORDER BY id').all(p.managerId, p.recipientId) as ProposalRow[]
  ).map((r) => plain<ProposalRow>(r));
  // M07 (AUTH-M07-B2 §9; security review L-2): when the composed revocation names the authorization,
  // proposals whose bookings are bound to ANOTHER authorization (an earlier generation) are left out,
  // so a generation-B revocation never touches or audits a historical generation-A booking. Unbound
  // (v6 back-filled) bookings keep the accepted pair-based M06 behaviour.
  const boundElsewhere = (proposalId: string) =>
    p.authorizationId !== undefined &&
    listBookingsForProposal(store, proposalId).some((b) => {
      const ba = store.db.prepare('SELECT relation, manager_auth_id FROM booking_authority WHERE booking_id = ?').get(b.id) as { relation: string; manager_auth_id: string | null } | undefined;
      return ba?.relation === 'manager' && ba.manager_auth_id !== p.authorizationId;
    });
  const scoped = proposals.filter((x) => !boundElsewhere(x.id));
  const withStart = scoped.map((proposal) => ({ proposal, currentStart: currentStart(store, proposal) ?? '0000-01-01T00:00' }));
  const bookings = scoped.flatMap((x) => listBookingsForProposal(store, x.id));
  const planned = bookingRevocationPlan({ managerId: p.managerId, recipientId: p.recipientId, now: p.now }, withStart, bookings);
  // M07 dispatch (AUTH-M07-B2 §9): a confirmed booking that already has a visit row (arrival opens at
  // S − 30 min) follows the M07 revocation matrix (applyVisitRevocationInTx), never the M06 U5 path.
  // Its booked proposal then stays frozen as history (bk_freeze_proposal), so the M06 proposal step for
  // it is dropped too; every other planned step is unchanged.
  const toM07 = new Set(planned.cancels.filter((id) => hasVisit(store, id)));
  const m07Proposals = new Set(bookings.filter((b) => toM07.has(b.id)).map((b) => b.proposal_id));
  const plan: RevocationPlan = {
    ...planned,
    cancels: planned.cancels.filter((id) => !toM07.has(id)),
    proposals: planned.proposals.filter((x) => !m07Proposals.has(x.proposalId)),
  };
  const byId = new Map(bookings.map((b) => [b.id, b]));

  for (const v of plan.voids) {
    writeBooking(store, byId.get(v.bookingId)!, { kind: 'void', reason: v.reason }, p.now);
    audit(store, 'system', 'booking_voided', { booking_id: v.bookingId, reason: v.reason }, p.now);
  }
  p.hooks?.afterStep?.('voids');
  for (const id of plan.cancels) {
    const b = byId.get(id)!;
    insertLedger(store, b, 'release', null, p.now, { basis: preVisitBasisFor('manager_authority_revoked', b, p.now), decidedBy: 'system' });
    writeBooking(store, b, { kind: 'cancel', reason: 'manager_authority_revoked' }, p.now);
    audit(store, 'system', 'booking_cancelled', { booking_id: id, reason: 'manager_authority_revoked' }, p.now);
  }
  p.hooks?.afterStep?.('cancels');
  for (const x of plan.lapsedAudits) audit(store, 'system', 'booking_authority_lapsed', { booking_id: x.bookingId, phase: x.phase }, p.now);
  p.hooks?.afterStep?.('audits');
  for (const x of plan.proposals) endProposalBySystemInTx(store, x.proposalId, 'manager_authority_revoked', p.now);
  p.hooks?.afterStep?.('proposals');
  return plan;
}

// ---- M07 read facts (AUTH-M07-B2; read-only, inline SQL so this module never imports visits.ts) -----

function m07Facts(store: Store, b: BookingRow) {
  const visit = (store.db.prepare('SELECT * FROM visits WHERE booking_id = ?').get(b.id) as VisitRow | undefined) ?? null;
  const binding = store.db.prepare('SELECT relation, manager_auth_id FROM booking_authority WHERE booking_id = ?').get(b.id) as
    | { relation: 'self' | 'manager' | 'unbound'; manager_auth_id: string | null }
    | undefined;
  const auth = binding?.manager_auth_id ? store.listManagerAuths().find((m) => m.id === binding.manager_auth_id) : undefined;
  const recipient = store.getRecipient(b.recipient_id);
  const facts = {
    binding: binding ?? null,
    boundAuthStatus: auth ? auth.status : null,
    boundManagerAccountId: auth ? auth.manager_account_id : null,
    recipientSelfAccountId: recipient?.self_account_id ?? null,
  };
  const count = (sql: string) => (store.db.prepare(sql).get(b.id) as { n: number }).n;
  return {
    visit: visit ? plain<VisitRow>(visit) : null,
    facts,
    settled: count('SELECT count(*) AS n FROM visit_settlements WHERE booking_id = ?') > 0,
    hasPayout: count('SELECT count(*) AS n FROM mock_payouts WHERE booking_id = ?') > 0,
    disputed: count('SELECT count(*) AS n FROM disputes WHERE booking_id = ?') > 0,
    blocking: count("SELECT count(*) AS n FROM incidents WHERE booking_id = ? AND blocking = 1 AND status IN ('open', 'triaged')") > 0,
  };
}

/** DV-2: once a visits row exists, M06 /cancel and prior-stage withdrawal are refused (409 visit_started). */
const hasVisit = (store: Store, bookingId: string) => store.db.prepare('SELECT 1 FROM visits WHERE booking_id = ?').get(bookingId) !== undefined;

// ---- M06 Batch 2 read helpers (T4; R2, R3, R5, R1). READ-ONLY: no write, no lazy void. ---------

type Account = AccountState & { id: string };

/** Everything a projection needs, loaded read-only; undefined if any piece is missing (fail closed). */
function viewContext(store: Store, bookingId: string, now: Date) {
  const l = load(store, bookingId, now);
  if (!l) return undefined;
  const place = getMeetingPlace(store, l.booking.meeting_place_id);
  const recipient = store.getRecipient(l.booking.recipient_id);
  const recipientName = recipient ? store.getPersona(recipient.persona_id)?.display_name : undefined;
  // VI-4 unified public identity: the companion's existing public display name (the profile must still exist).
  const companionProfile = store.getCompanionProfileByPersona(l.booking.companion_account_id);
  const companionAlias = companionProfile ? store.getPersona(companionProfile.persona_id)?.display_name : undefined;
  if (!place || !recipient || recipientName === undefined || companionAlias === undefined) return undefined;
  const ledger = listLedger(store, l.booking.id);
  return {
    ...l,
    place,
    recipient,
    recipientName,
    companionAlias,
    channel: consentChannel(recipient),
    bookingCharge: ledger.find((x) => x.kind === 'charge') ?? null,
    hasRelease: ledger.some((x) => x.kind === 'release'),
  };
}
type ViewCtx = NonNullable<ReturnType<typeof viewContext>>;

/**
 * R2: the caller's roles. Requester only while still self or an ACTIVE manager (a revoked manager
 * loses read access at once; a restricted requester keeps it). The recipient's own account and the
 * selected companion keep read access in every status. Null = not a party (404).
 */
function rolesOf(actor: Account, v: ViewCtx): BookingRoles | null {
  const roles: BookingRoles = {
    requester: v.booking.requester_account_id === actor.id && v.flags.requesterRelation,
    selfRecipient: v.recipient.self_account_id !== null && v.recipient.self_account_id === actor.id,
    companion: v.booking.companion_account_id === actor.id,
    selfRecipientActive: actor.status === 'active',
  };
  return roles.requester || roles.selfRecipient || roles.companion ? roles : null;
}

/** The caller's projection of one booking (party or companion), or undefined → identical 404. */
export function bookingViewFor(store: Store, actor: Account, bookingId: string, now: Date) {
  const v = viewContext(store, bookingId, now);
  if (!v) return undefined;
  const roles = rolesOf(actor, v);
  if (!roles) return undefined;
  const m = m07Facts(store, v.booking);
  // DV-2: with a visit row, the M06 cancel and prior-stage withdrawal are no longer offered.
  const actions = actionsFor({ ...v, now, roles, overlap: v.booking.status === 'pending' && overlapsConfirmed(store, v.booking) }).filter(
    (a) => !(m.visit && (a === 'cancel' || a === 'consent_withdraw')),
  );
  const companionState = store.getAccountState(v.booking.companion_account_id);
  const requesterState = store.getAccountState(v.booking.requester_account_id);
  const m07 = m07ViewFields({
    booking: v.booking,
    visit: m.visit,
    settled: m.settled,
    hasCharge: v.bookingCharge !== null,
    hasRelease: v.hasRelease,
    hasPayout: m.hasPayout,
    disputed: m.disputed,
    blockingOpenOrTriaged: m.blocking,
    rel: REL(m.facts),
    requesterCapable: requesterState !== undefined && capabilitiesOf(requesterState).requester,
    companionCapable: companionState !== undefined && capabilitiesOf(companionState).companion,
    actorRequesterCapable: capabilitiesOf(actor).requester,
    actorActive: actor.status === 'active',
    roles: {
      companion: roles.companion,
      rcpt: roles.selfRecipient && !roles.companion,
      relActor: REL_ACTOR(actor.id, m.facts),
      canReadM06: true,
    },
    now,
  });
  const extra = {
    place: v.place,
    proposal: v.proposal,
    consents: v.consents,
    hasCharge: v.bookingCharge !== null,
    hasRelease: v.hasRelease,
    now,
    requesterRelation: v.flags.requesterRelation,
    actionsAllowed: actions,
    m07,
  };
  if (roles.companion) {
    // D3 is a separate gate: available only when meetingDetail itself would succeed.
    const detailAvailable = meetingDetail(store, { actorId: actor.id, bookingId, now }).ok;
    return companionBookingView(v.booking, { ...extra, detailAvailable });
  }
  return partyBookingView(v.booking, {
    ...extra,
    recipientName: v.recipientName,
    companionAlias: v.companionAlias,
    rescheduleState: rescheduleStateOf(listBookingsForProposal(store, v.booking.proposal_id)),
  });
}

/** Every booking the caller may read, newest first. */
export function listBookingViewsFor(store: Store, actor: Account, now: Date) {
  // Pre-filter to rows where the caller could be a party; bookingViewFor still decides (R2).
  const ids = store.db
    .prepare(
      `SELECT id FROM bookings
       WHERE requester_account_id = ? OR companion_account_id = ?
          OR recipient_id IN (SELECT id FROM recipient_profiles WHERE self_account_id = ?)
       ORDER BY created_at DESC, id DESC`,
    )
    .all(actor.id, actor.id, actor.id) as { id: string }[];
  return ids.flatMap(({ id }) => {
    const view = bookingViewFor(store, actor, id, now);
    return view ? [view] : [];
  });
}

/** R5: the requester-only F02 summary for a proposal ({id, status, sub_stage}, or null). */
export function bookingSummaryFor(store: Store, p: ProposalRow, now: Date): { id: string; status: string; sub_stage: string | null } | null {
  const relation = progressFlags(store, p, now).requesterRelation;
  const b = selectSummaryBooking(listBookingsForProposal(store, p.id), p, relation, now);
  if (!b) return null;
  return { id: b.id, status: b.status, sub_stage: subStage(b, p, listConsents(store, b.id), relation, now) };
}

/** R1: the OPS projection with the decisions OPS may record now (accountless recipients only). */
export function opsBookingViewFor(store: Store, bookingId: string, now: Date) {
  const v = viewContext(store, bookingId, now);
  if (!v || v.channel !== 'operator_simulation') return undefined;
  return opsBookingView(v.booking, {
    place: v.place,
    proposal: v.proposal,
    consents: v.consents,
    requesterRelation: v.flags.requesterRelation,
    now,
    recipientName: v.recipientName,
    companionAlias: v.companionAlias,
    decisions: hasVisit(store, v.booking.id) ? [] : opsDecisionsFor({ ...v, now }), // DV-2
  });
}

/** R1 (B2-Q2 Option C): accountless recipients' bookings with at least one actionable decision. */
export function opsVisitConsentItems(store: Store, now: Date) {
  const ids = store.db
    .prepare("SELECT id FROM bookings WHERE status IN ('pending', 'confirmed') ORDER BY start_min, id")
    .all() as { id: string }[];
  return ids.flatMap(({ id }) => {
    if (hasVisit(store, id)) return []; // DV-2: the OPS visit-consent list excludes a booking with a visit
    const view = opsBookingViewFor(store, id, now);
    return view && view.decisions_allowed.length > 0 ? [view] : [];
  });
}

/**
 * Requester-only booking options for an agreed proposal: compatible venues (PARTY labels),
 * Option D state and whether a booking can be created now. The same gates as createBooking, in
 * the same order: not_found (non-requester, unknown, revoked) → 403 → (no body here).
 */
export function bookingOptionsFor(store: Store, p: { actorId: string | null; proposalId: string; now: Date }) {
  const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
  if (!actor) return fail('no_persona');
  const proposal = PROPOSAL_ID_RE.test(p.proposalId) ? store.getProposal(p.proposalId) : undefined;
  if (!proposal || proposal.requester_account_id !== actor.id) return fail('not_found');
  const flags = progressFlags(store, proposal, p.now);
  if (!flags.requesterRelation) return fail('not_found');
  if (!flags.requesterCapable) return fail('requester_not_eligible');
  const existing = listBookingsForProposal(store, proposal.id);
  const pre = createChecksBeforeVenue(store, proposal, flags, p.now);
  const blocked = pre.ok ? createChecksAfterVenue(existing, proposal, flags, pre.rev, p.now) : pre;
  const venues = listMeetingPlaces(store)
    .filter((m) => venueCompatible(m, proposal))
    .map((m) => ({ meeting_place_id: m.id, kind: m.kind, label_zh: m.label_party_zh, label_en: m.label_party_en }));
  const live = existing.find((b) => effectivelyLive(b, proposal, flags.requesterRelation, p.now));
  const unavailable = blocked ? blocked.error : venues.length === 0 ? 'booking_unavailable' : null;
  return {
    ok: true as const,
    options: {
      proposal_id: proposal.id,
      expected_revision: proposal.current_revision,
      can_create: unavailable === null,
      unavailable_reason: unavailable,
      live_booking_id: live?.id ?? null,
      reschedule_state: rescheduleStateOf(existing),
      venues,
    },
  };
}
