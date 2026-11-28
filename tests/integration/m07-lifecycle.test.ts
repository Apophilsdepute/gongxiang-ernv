// M07 Batch 2 CP-2: visit lifecycle and settlement through the store API (§B, §C.4, §D.3–§D.5;
// AUTH-M07-B2). Positive paths, exception paths, exact replay (D-2), refusals and notices.
// Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { advanceClockInTx, clockState } from '../../src/store/clock.ts';
import {
  arrivalDecisionOps,
  arrivalDecisionSelf,
  arriveVisit,
  checkInVisit,
  checkOutVisit,
  confirmVisit,
  deskVisitAction,
  lateCheckOutVisit,
  emergencyVisit,
  noShowVisit,
  stopVisit,
  stopVisitOps,
  unavailableVisit,
} from '../../src/store/visits.ts';
import { recordConsentSelf } from '../../src/store/bookings.ts';
import { advance } from '../support/visits.ts';
import {
  atE,
  atS,
  coherent,
  COMPANION,
  confirmedManaged,
  confirmedSelf,
  count,
  ledgerKinds,
  notices,
  OPS,
  okResult,
  restrictAccount,
  type Scratch,
  scratchStore,
  settlementOf,
  steps,
  toAwaiting,
  toInProgress,
  unchanged,
  visitRow,
  vver,
} from '../support/visits-http.ts';

let s: Scratch;
afterEach(() => s?.cleanup());
const fresh = () => (s = scratchStore());

describe('normal path (§B): arrive → grant → check-in → check-out → confirm', () => {
  it('self-recipient (王阿姨): every step, no money until confirmation, one payout, order system-closed', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    steps.arrive(store, b);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'arrived', version: 1, last_action: 'arrive', last_actor: COMPANION });
    steps.grant(store, b);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'arrival_confirmed', version: 2 });
    steps.checkIn(store, b);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'in_progress', version: 3 });
    steps.checkOut(store, b);
    const v = visitRow(store, b.id)!;
    expect(v).toMatchObject({ state: 'awaiting_review', version: 4 });
    expect(Date.parse(v.review_deadline as string) - Date.parse(v.checked_out_at as string)).toBe(24 * 3600_000);
    expect(ledgerKinds(store, b.id)).toEqual(['charge']); // I2: check-out moves no money
    expect(count(store, 'mock_payouts')).toBe(0);
    okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed', version: 5, last_action: 'settle', last_actor: 'p-wang' });
    expect(settlementOf(store, b.id)).toEqual({ outcome: 'payout', basis: 'requester_confirmed', decided_by: 'p-wang' });
    expect(count(store, 'mock_payouts', 'booking_id = ?', b.id)).toBe(1);
    expect(ledgerKinds(store, b.id)).toEqual(['charge']);
    expect(store.getOrder('o-wang-1')).toMatchObject({ status: 'closed' }); // R5 (OD-M7-20)
    expect(store.auditEvents().map((e) => e.operation)).toEqual(expect.arrayContaining(['visit_arrived', 'visit_checked_in', 'visit_checked_out', 'visit_closed', 'order_closed_by_system']));
    // the booking row is never updated on visit paths
    expect(store.db.prepare('SELECT status, version FROM bookings WHERE id = ?').get(b.id)).toEqual({ status: 'confirmed', version: b.version });
    coherent(store);
  });

  it('accountless recipient (李奶奶 via OPS) managed by 李女士: notices only to eligible account holders, never to the actor', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    okResult(confirmVisit(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 5) }));
    expect(notices(store, b.id)).toEqual([
      { account_id: 'p-li-daughter', type: 'companion_arrived' },
      // OPS grant: both account holders (no recipient account exists)
      { account_id: 'p-li-daughter', type: 'visit_checked_in' },
      { account_id: 'p-li-daughter', type: 'visit_checked_out' },
      { account_id: 'p-chen', type: 'visit_completed' },
    ]);
    expect(count(store, 'arrival_consents', "booking_id = ? AND method = 'operator_simulation' AND actor = 'operator'", b.id)).toBe(1);
    expect(store.getProposal(b.proposal_id)?.origin).toBe('profile'); // no order to close
    coherent(store);
  });
});

describe('exception paths (each with its own close_reason, AT-12)', () => {
  it('V3 arrival refusal (AT-28): closed/arrival_refused, release, check-in impossible', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    steps.arrive(store, b);
    okResult(arrivalDecisionSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1, decision: 'refuse' }, now: atS(b, -5) }));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'arrival_refused' });
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
    expect(checkInVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 2 }, now: atS(b, 1) })).toEqual({ ok: false, error: 'visit_closed' });
    coherent(store);
  });

  it('§D.3 step 9 (review Low-2): the action audit is written after the settlement, the order close and the notices', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    steps.arrive(store, b);
    const n = store.auditEvents().length;
    okResult(arrivalDecisionSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1, decision: 'refuse' }, now: atS(b, -5) }));
    expect(store.auditEvents().slice(n).map((e) => e.operation)).toEqual(['order_closed_by_system', 'visit_closed', 'visit_arrival_refused']);
  });

  it('V11 companion no-show (requester, and the OPS desk) and V12 recipient unavailable (companion, and the desk)', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    okResult(noShowVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, 30) }));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'companion_no_show', version: 1 });
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
    coherent(store);
    s.cleanup();
    const t2 = fresh();
    const b2 = confirmedManaged(t2.store);
    okResult(deskVisitAction(t2.store, { ...OPS, action: 'no_show', bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, 31) }));
    expect(settlementOf(t2.store, b2.id)).toEqual({ outcome: 'release', basis: 'companion_no_show', decided_by: 'operator' });
    s.cleanup();
    const t3 = fresh();
    const b3 = confirmedSelf(t3.store);
    steps.arrive(t3.store, b3, -10);
    okResult(unavailableVisit(t3.store, { actorId: COMPANION, bookingId: b3.id, input: { expectedVersion: 1 }, now: atS(b3, 20) }));
    expect(visitRow(t3.store, b3.id)).toMatchObject({ close_reason: 'recipient_unavailable' });
    s.cleanup();
    const t4 = fresh();
    const b4 = confirmedSelf(t4.store);
    steps.arrive(t4.store, b4, -10);
    okResult(deskVisitAction(t4.store, { ...OPS, action: 'recipient_unavailable', bookingId: b4.id, input: { expectedVersion: 1 }, now: atS(b4, 25) }));
    expect(settlementOf(t4.store, b4.id)).toMatchObject({ basis: 'recipient_unavailable', decided_by: 'operator' });
    expect(t4.store.auditEvents().filter((e) => e.operation === 'visit_closed').map((e) => e.actor)).toEqual(['operator']);
    coherent(t4.store);
  }, 20_000);

  it('OD-M7-21: a restricted companion checks out into needs_review/companion_restricted; no review window, no money', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    toInProgress(store, b);
    restrictAccount(store, COMPANION);
    steps.checkOut(store, b);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'companion_restricted', review_deadline: null });
    expect(ledgerKinds(store, b.id)).toEqual(['charge']);
    expect(count(store, 'mock_payouts')).toBe(0);
  });

  it('V5L: a late check-out at ≥ G moves in_progress to needs_review/checkout_late (never awaiting_review; N45)', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    toInProgress(store, b);
    okResult(lateCheckOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 3 }, now: atE(b, 60) }));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'checkout_late', review_deadline: null });
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 61) })).toEqual({ ok: false, error: 'invalid_transition' });
  });

  it('V5L on needs_review/checkout_missing writes one late record only; an exact repeat writes nothing (D-5)', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    toInProgress(store, b);
    advance(store, b, 'needs_review', 61 + b.end_min - b.start_min, { reviewReason: 'checkout_missing' }); // the sweep's effect (Batch 1 helper)
    const ver = vver(store, b.id);
    okResult(lateCheckOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: ver }, now: atE(b, 70) }));
    expect(count(store, 'visit_late_records', 'booking_id = ?', b.id)).toBe(1);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'checkout_missing', version: ver });
    const again = unchanged(s, () => lateCheckOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: ver }, now: atE(b, 80) }));
    expect(again).toEqual({ ok: true, bookingId: b.id, noop: true });
  });
});

describe('exact replay (§C.4, D-2) and refusals write nothing (demo_clock included)', () => {
  it('a non-closing step: same actor, same action, predecessor version → 200 no-op; anything else → stale_version', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    steps.arrive(store, b);
    const hw = clockState(store).high_water_ms;
    expect(unchanged(s, () => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, -9) }))).toEqual({ ok: true, bookingId: b.id, replay: true, noop: true });
    expect(clockState(store).high_water_ms).toBe(hw);
    expect(unchanged(s, () => checkInVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, -9) }))).toEqual({ ok: false, error: 'stale_version' });
    expect(unchanged(s, () => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 7 }, now: atS(b, -9) }))).toEqual({ ok: false, error: 'stale_version' }); // future
  });

  it('a closing step (D-2): the confirmation replays through its immutable settlement; other actors and bases never do', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    for (let i = 0; i < 5; i++) {
      expect(unchanged(s, () => confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 31 + i) }))).toEqual({ ok: true, bookingId: b.id, replay: true, noop: true });
    }
    expect(unchanged(s, () => confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 5 }, now: atE(b, 40) }))).toEqual({ ok: false, error: 'visit_settled' });
    expect(unchanged(s, () => confirmVisit(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 40) }))).toEqual({ ok: false, error: 'not_found' });
    expect(count(store, 'visit_settlements')).toBe(1);
    expect(count(store, 'mock_payouts')).toBe(1);
  });

  it('refusal and replay of an arrival refusal and a no-show (each closing action individually)', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedManaged(store);
    steps.arrive(store, b);
    okResult(arrivalDecisionOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 1, decision: 'refuse' }, now: atS(b, -5) }));
    expect(unchanged(s, () => arrivalDecisionOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 1, decision: 'refuse' }, now: atS(b, -4) }))).toMatchObject({ ok: true, replay: true });
    expect(unchanged(s, () => arrivalDecisionOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 1, decision: 'grant' }, now: atS(b, -4) }))).toEqual({ ok: false, error: 'stale_version' });
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedSelf(s.store);
    okResult(noShowVisit(s.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, 40) }));
    expect(unchanged(s, () => noShowVisit(s.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, 41) }))).toMatchObject({ ok: true, replay: true });
    // the desk's settlement is not the requester's replay (different actor)
    expect(unchanged(s, () => deskVisitAction(s.store, { ...OPS, action: 'no_show', bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, 41) }))).toEqual({ ok: false, error: 'stale_version' });
  }, 20_000);

  it('non-parties, wrong channels and malformed bodies: the same 404 or 400, nothing written', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    const now = atS(b, -10);
    for (const actorId of ['p-zhou', 'p-wang', 'p-li-daughter']) {
      expect(unchanged(s, () => arriveVisit(store, { actorId, bookingId: b.id, input: { expectedVersion: 0 }, now }))).toEqual({ ok: false, error: 'not_found' });
    }
    expect(unchanged(s, () => arriveVisit(store, { actorId: 'p-zhou', bookingId: 'bk-ffffffffffffffff', input: null, now }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 0, actor: 'p-wang' }, now }))).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(unchanged(s, () => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: -1 }, now }))).toEqual({ ok: false, error: 'invalid_field', field: 'expectedVersion' });
    expect(unchanged(s, () => arriveVisit(store, { actorId: null, bookingId: b.id, input: { expectedVersion: 0 }, now }))).toEqual({ ok: false, error: 'no_persona' });
    // OPS may not decide for a recipient who has an account (mutually exclusive channels)
    steps.arrive(store, b);
    expect(unchanged(s, () => arrivalDecisionOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 1, decision: 'grant' }, now: atS(b, -5) }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => arrivalDecisionSelf(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 1, decision: 'grant' }, now: atS(b, -5) }))).toEqual({ ok: false, error: 'not_found' });
  });

  it('capability: a restricted companion cannot arrive (403); a restricted requester blocks START (409 requester_restricted)', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    restrictAccount(store, COMPANION);
    expect(unchanged(s, () => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, -10) }))).toEqual({ ok: false, error: 'companion_not_eligible' });
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedSelf(s.store);
    restrictAccount(s.store, 'p-wang');
    expect(unchanged(s, () => arriveVisit(s.store, { actorId: COMPANION, bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, -10) }))).toEqual({ ok: false, error: 'requester_restricted' });
  }, 20_000);
});

describe('G1-D in M07 writes (D-1)', () => {
  it('an M07 write after an M06 write and a backwards host clock uses one floored time and persists the high-water mark', () => {
    s = scratchStore();
    const { store } = s;
    const b = confirmedSelf(store);
    store.transaction(() => advanceClockInTx(store, atS(b, -20).getTime(), atS(b, -10).getTime()));
    steps.arrive(store, b, -10);
    const arrived = visitRow(store, b.id)!.arrived_at as string;
    // the host clock goes back 5 min: the grant is floored at the visit's own updated_at
    okResult(arrivalDecisionSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1, decision: 'grant' }, now: atS(b, -15) }));
    const v = visitRow(store, b.id)!;
    expect(v.updated_at).toBe(arrived);
    const consentAt = (store.db.prepare('SELECT at FROM arrival_consents WHERE booking_id = ?').get(b.id) as { at: string }).at;
    expect(consentAt).toBe(arrived);
    expect(clockState(store).high_water_ms).toBe(Date.parse(arrived));
    void checkOutVisit;
  });
});

// ---- CP-3: STOP and V10 (never time-gated; D-3) ------------------------------------------------------

describe('STOP (RCPT; never time-gated)', () => {
  const stop = (b: { id: string }, actorId: string, expectedVersion: number, now: Date) => stopVisit(s.store, { actorId, bookingId: b.id, input: { expectedVersion }, now });

  it('N49: STOP before E with no visit produces exactly the M06 withdrawal rows (U5), and the M06 /consent route is unchanged', () => {
    const rows = (store: typeof s.store, id: string) => ({
      booking: store.db.prepare('SELECT status, end_reason, version FROM bookings WHERE id = ?').get(id),
      consents: store.db.prepare('SELECT stage, decision, method, actor FROM visit_consents WHERE booking_id = ? ORDER BY seq').all(id),
      ledger: ledgerKinds(store, id),
      settlement: settlementOf(store, id),
      closures: count(store, 'booking_closures'),
      visits: count(store, 'visits'),
      notices: count(store, 'mock_notifications'),
      clock: clockState(store),
      audits: store.auditEvents().map((e) => e.operation).slice(-3),
    });
    s = scratchStore();
    const b1 = confirmedSelf(s.store);
    okResult(stop(b1, 'p-wang', 0, atS(b1, 30)));
    const viaStop = rows(s.store, b1.id);
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedSelf(s.store);
    expect(recordConsentSelf(s.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: b2.version, decision: 'withdraw' }, now: atS(b2, 30) })).toMatchObject({ ok: true });
    expect(rows(s.store, b2.id)).toEqual(viaStop);
    expect(viaStop.settlement).toMatchObject({ basis: 'consent_withdrawn_prior' });
    expect(viaStop.closures).toBe(0);
  });

  it('N41: STOP in arrival_confirmed after E → closed/recipient_stopped with release; STOP after E with no visit inserts closed/recipient_stopped', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    steps.arrive(s.store, b);
    steps.grant(s.store, b);
    okResult(stop(b, 'p-wang', 2, atE(b, 5)));
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'recipient_stopped' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge', 'release']);
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedSelf(s.store);
    okResult(stop(b2, 'p-wang', 0, atE(b2, 90)));
    expect(visitRow(s.store, b2.id)).toMatchObject({ state: 'closed', close_reason: 'recipient_stopped', version: 1 });
    expect(ledgerKinds(s.store, b2.id)).toEqual(['charge', 'release']);
    coherent(s.store);
  });

  it('STOP after check-in → needs_review/recipient_stopped (moderator); never forced; D-3: an older valid version is still evaluated against the current state', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toInProgress(s.store, b);
    okResult(stop(b, 'p-wang', 2, atS(b, 30))); // the client still saw arrival_confirmed (version 2)
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'recipient_stopped' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge']);
    expect(unchanged(s, () => stop(b, 'p-wang', 9, atS(b, 31)))).toEqual({ ok: false, error: 'stale_version' }); // a future version
    // exact replay of the needs_review STOP, and the record-only repeat in needs_review (D-5)
    expect(unchanged(s, () => stop(b, 'p-wang', 3, atS(b, 32)))).toMatchObject({ ok: true, replay: true });
    expect(unchanged(s, () => stop(b, 'p-wang', 4, atS(b, 33)))).toMatchObject({ ok: true, noop: true });
  });

  it('N46: STOP by the manager, the companion, or OPS for a recipient with an account → 404 (nothing written)', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    steps.arrive(s.store, b);
    for (const actorId of [COMPANION, 'p-zhou']) expect(unchanged(s, () => stop(b, actorId, 1, atS(b, -5)))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => stopVisitOps(s.store, { ...OPS, input: { bookingId: b.id, expectedVersion: 1 }, now: atS(b, -5) }))).toEqual({ ok: false, error: 'not_found' });
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedManaged(s.store);
    steps.arrive(s.store, b2);
    expect(unchanged(s, () => stopVisit(s.store, { actorId: 'p-li-daughter', bookingId: b2.id, input: { expectedVersion: 1 }, now: atS(b2, -5) }))).toEqual({ ok: false, error: 'not_found' });
    okResult(stopVisitOps(s.store, { ...OPS, input: { bookingId: b2.id, expectedVersion: 1 }, now: atS(b2, -5) })); // the accountless recipient's channel
    expect(visitRow(s.store, b2.id)).toMatchObject({ close_reason: 'recipient_stopped' });
  }, 20_000);

  it('a restricted self-recipient may STOP (never grant); a STOP replay of a closing STOP is a no-op', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    steps.arrive(s.store, b);
    restrictAccount(s.store, 'p-wang');
    expect(unchanged(s, () => arrivalDecisionSelf(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1, decision: 'grant' }, now: atS(b, -5) }))).toEqual({ ok: false, error: 'recipient_not_eligible' });
    okResult(stop(b, 'p-wang', 1, atS(b, -5)));
    expect(unchanged(s, () => stop(b, 'p-wang', 1, atS(b, -4)))).toMatchObject({ ok: true, replay: true });
  });
});

describe('V10 emergency (never time-gated; no external call)', () => {
  const emergency = (b: { id: string }, actorId: string, expectedVersion: number, now: Date) => emergencyVisit(s.store, { actorId, bookingId: b.id, input: { expectedVersion }, now });

  it('before S with no visit (companion): the booking is cancelled with emergency_prestart and an emergency closure row; an exact replay writes nothing', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    okResult(emergency(b, COMPANION, 0, atS(b, -120)));
    expect(s.store.db.prepare('SELECT status, end_reason FROM bookings WHERE id = ?').get(b.id)).toEqual({ status: 'cancelled', end_reason: 'companion_cancelled' });
    expect(settlementOf(s.store, b.id)).toEqual({ outcome: 'release', basis: 'emergency_prestart', decided_by: COMPANION });
    expect(s.store.db.prepare('SELECT emergency, by_role FROM booking_closures WHERE booking_id = ?').get(b.id)).toEqual({ emergency: 1, by_role: 'companion' });
    expect(unchanged(s, () => emergency(b, COMPANION, 0, atS(b, -110)))).toMatchObject({ ok: true, replay: true });
    coherent(s.store);
  });

  it('before S via the recipient channel: the withdrawal path with emergency_prestart; at/after S without check-in → closed/emergency_pre_checkin (release)', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    okResult(emergency(b, 'p-wang', 0, atS(b, -120)));
    expect(s.store.db.prepare('SELECT status, end_reason FROM bookings WHERE id = ?').get(b.id)).toEqual({ status: 'cancelled', end_reason: 'consent_withdrawn' });
    expect(s.store.db.prepare('SELECT emergency, by_role FROM booking_closures WHERE booking_id = ?').get(b.id)).toEqual({ emergency: 1, by_role: 'recipient' });
    s.cleanup();
    s = scratchStore();
    const b2 = confirmedSelf(s.store);
    okResult(emergency(b2, 'p-wang', 0, atS(b2, 0)));
    expect(visitRow(s.store, b2.id)).toMatchObject({ state: 'closed', close_reason: 'emergency_pre_checkin' });
    s.cleanup();
    s = scratchStore();
    const b3 = confirmedSelf(s.store);
    steps.arrive(s.store, b3);
    okResult(emergency(b3, COMPANION, 1, atS(b3, -5)));
    expect(visitRow(s.store, b3.id)).toMatchObject({ close_reason: 'emergency_pre_checkin' });
    expect(ledgerKinds(s.store, b3.id)).toEqual(['charge', 'release']);
  }, 20_000);

  it('after check-in → needs_review/emergency_after_checkin (no money); N44 (store part): V10 after G is accepted', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toInProgress(s.store, b);
    okResult(emergency(b, COMPANION, 3, atE(b, 120))); // long after G
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'emergency_after_checkin' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge']);
    expect(unchanged(s, () => emergency(b, 'p-zhou', 4, atE(b, 121)))).toEqual({ ok: false, error: 'not_found' });
  });
});
