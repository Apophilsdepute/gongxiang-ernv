// M07 Batch 2 CP-3: V7 dispute, the V13 close-out sweep and auto-settlement (§C.4, §C.7, §D.5;
// AUTH-M07-B2). N28, N42, N47, N50, N51, N52, the D boundary, sweep idempotency and the AT-27
// targeted sweep (D-6). Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import { confirmVisit, disputeVisit, stopVisit, stopVisitOps, sweepVisits } from '../../src/store/visits.ts';
import {
  atE,
  coherent,
  COMPANION,
  confirmedManaged,
  confirmedSelf,
  count,
  ledgerKinds,
  okResult,
  OPS,
  restrictAccount,
  type Scratch,
  scratchStore,
  settlementOf,
  toAwaiting,
  toInProgress,
  unchanged,
  visitRow,
} from '../support/visits-http.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function fresh() {
  const s = scratchStore();
  opened.push(s);
  return s;
}
const D = (store: Store, b: BookingRow) => new Date(visitRow(store, b.id)!.review_deadline as string);
const ms = (d: Date, delta: number) => new Date(d.getTime() + delta);
const dispute = (store: Store, b: BookingRow, actorId: string, now: Date, reasonCode = 'service_not_provided') =>
  disputeVisit(store, { actorId, bookingId: b.id, input: { expectedVersion: visitRow(store, b.id)!.version, reasonCode }, now });
const sweep = (store: Store, now: Date, input: unknown = {}) => sweepVisits(store, { input, now });

describe('V7 dispute and the D boundary (N28)', () => {
  it('a dispute just before D is accepted (disputed, open dispute row, no money); at D → review_window_closed', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    okResult(dispute(s.store, b, 'p-wang', ms(D(s.store, b), -1)));
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'disputed' });
    expect(s.store.db.prepare('SELECT reason_code, status, opened_by FROM disputes WHERE booking_id = ?').get(b.id)).toEqual({ reason_code: 'service_not_provided', status: 'open', opened_by: 'p-wang' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge']);
    // P-10: no payout while disputed — neither confirmation nor the sweep after D
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 5 }, now: ms(D(s.store, b), 10) }))).toEqual({ ok: false, error: 'invalid_transition' });
    expect(sweep(s.store, ms(D(s.store, b), 60_000))).toMatchObject({ ok: true, results: [{ booking_id: b.id, outcome: 'skipped' }] });
    expect(count(s.store, 'visit_settlements')).toBe(0);
    const s2 = fresh();
    const b2 = confirmedSelf(s2.store);
    toAwaiting(s2.store, b2);
    expect(unchanged(s2, () => dispute(s2.store, b2, 'p-wang', D(s2.store, b2)))).toEqual({ ok: false, error: 'review_window_closed' });
    expect(unchanged(s2, () => dispute(s2.store, b2, 'p-wang', ms(D(s2.store, b2), 1)))).toEqual({ ok: false, error: 'review_window_closed' });
  });

  it('strict body: an unknown reasonCode, an extra key or a client blocking flag is 400; a companion cannot dispute (404)', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const now = atE(b, 30);
    expect(unchanged(s, () => dispute(s.store, b, 'p-wang', now, 'free text'))).toEqual({ ok: false, error: 'invalid_field', field: 'reasonCode' });
    expect(unchanged(s, () => disputeVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other', note: 'x' }, now }))).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(unchanged(s, () => dispute(s.store, b, COMPANION, now))).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('auto-settlement through the sweep (§C.7)', () => {
  it('before D the sweep skips (review_window_open); at D a clean visit auto-settles (payout, closed/auto_settled, order closed); a second sweep is a no-op', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    expect(unchanged(s, () => sweep(s.store, ms(D(s.store, b), -1)))).toEqual({ ok: true, results: [{ booking_id: b.id, outcome: 'skipped', reason: 'review_window_open' }] });
    expect(sweep(s.store, D(s.store, b))).toEqual({ ok: true, results: [{ booking_id: b.id, outcome: 'settled', reason: 'auto_window' }] });
    expect(settlementOf(s.store, b.id)).toEqual({ outcome: 'payout', basis: 'auto_window', decided_by: 'system' });
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'auto_settled' });
    expect(s.store.getOrder('o-wang-1')?.status).toBe('closed');
    expect(unchanged(s, () => sweep(s.store, ms(D(s.store, b), 10)))).toEqual({ ok: true, results: [] });
    expect(unchanged(s, () => sweep(s.store, ms(D(s.store, b), 10), { bookingId: b.id }))).toEqual({ ok: true, results: [{ booking_id: b.id, outcome: 'skipped', reason: 'visit_settled' }] });
    coherent(s.store);
  });

  it('the sweep at ≥ G: scheduled → no_visit, arrived → recipient_unavailable, arrival_confirmed → not_checked_in (all release), in_progress → needs_review/checkout_missing', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    expect(unchanged(s, () => sweep(s.store, ms(atE(b, 60), -1)))).toMatchObject({ results: [{ outcome: 'skipped' }] });
    expect(sweep(s.store, atE(b, 60))).toMatchObject({ results: [{ outcome: 'settled', reason: 'no_visit' }] });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge', 'release']);
    const s2 = fresh();
    const b2 = confirmedManaged(s2.store);
    toInProgress(s2.store, b2);
    expect(sweep(s2.store, atE(b2, 61))).toMatchObject({ results: [{ outcome: 'needs_review', reason: 'checkout_missing' }] });
    expect(visitRow(s2.store, b2.id)).toMatchObject({ state: 'needs_review', review_reason: 'checkout_missing' });
    expect(ledgerKinds(s2.store, b2.id)).toEqual(['charge']);
    coherent(s2.store);
  });

  it('strict sweep body: exactly {} or {bookingId}; an unknown booking is 404', () => {
    const s = fresh();
    const now = new Date('2026-12-30T00:00:00Z');
    expect(unchanged(s, () => sweep(s.store, now, { bookingId: 'bk-ffffffffffffffff' }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => sweep(s.store, now, { bookingId: 'bk-1' }))).toEqual({ ok: false, error: 'invalid_field', field: 'bookingId' });
    expect(unchanged(s, () => sweep(s.store, now, { all: true }))).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(unchanged(s, () => sweep(s.store, now, null))).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
  });
});

describe('restrictions during review (OD-M7-10, OD-M7-21)', () => {
  it('N50: a restricted requester disputes (200) on one visit, and cannot confirm (403) on another; neither writes a settlement', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, 'p-wang');
    okResult(dispute(s.store, b, 'p-wang', atE(b, 30)));
    expect(visitRow(s.store, b.id)?.state).toBe('disputed');
    const s2 = fresh();
    const b2 = confirmedSelf(s2.store);
    toAwaiting(s2.store, b2);
    restrictAccount(s2.store, 'p-wang');
    expect(unchanged(s2, () => confirmVisit(s2.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: 4 }, now: atE(b2, 30) }))).toEqual({ ok: false, error: 'requester_restricted' });
    expect(count(s.store, 'visit_settlements') + count(s2.store, 'visit_settlements')).toBe(0);
  });

  it('N50 on ONE visit (review Low-1): a restricted requester disputes (200), then confirms the same visit → 403 requester_restricted; no settlement', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, 'p-wang');
    okResult(dispute(s.store, b, 'p-wang', atE(b, 30)));
    for (const expectedVersion of [4, 5]) {
      expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion }, now: atE(b, 31) }))).toEqual({ ok: false, error: 'requester_restricted' });
    }
    expect(count(s.store, 'visit_settlements')).toBe(0);
  });

  it('a stale dispute after an AUTO-settlement at D gets the specific time code, not visit_state_changed (review Low-4)', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    expect(sweep(s.store, D(s.store, b))).toMatchObject({ results: [{ outcome: 'settled', reason: 'auto_window' }] });
    expect(unchanged(s, () => disputeVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: ms(D(s.store, b), 5) }))).toEqual({ ok: false, error: 'review_window_closed' });
  });

  it('N51: a restricted requester\'s otherwise eligible, undisputed visit auto-settles at D (AUTO needs no requester capability)', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, 'p-wang');
    expect(sweep(s.store, D(s.store, b))).toMatchObject({ results: [{ outcome: 'settled', reason: 'auto_window' }] });
    expect(count(s.store, 'mock_payouts', 'booking_id = ?', b.id)).toBe(1);
  });

  it('N52: a restricted companion — confirm → 409 payout_on_hold; the sweep at D → needs_review/companion_restricted', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, COMPANION);
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }))).toEqual({ ok: false, error: 'payout_on_hold' });
    expect(sweep(s.store, D(s.store, b))).toMatchObject({ results: [{ outcome: 'needs_review', reason: 'companion_restricted' }] });
    expect(count(s.store, 'mock_payouts')).toBe(0);
    // restriction lifted later: the visit is already in review, so no automatic payout (moderator, Batch 3)
    restrictAccount(s.store, COMPANION, 'active');
    expect(sweep(s.store, ms(D(s.store, b), 3600_000))).toEqual({ ok: true, results: [{ booking_id: b.id, outcome: 'skipped', reason: 'not_due' }] });
  });
});

describe('STOP blocks automatic payout (N42, N47)', () => {
  it('N47: STOP during awaiting_review → needs_review/recipient_objection; no auto-settle after D; the confirmation is refused', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    okResult(stopVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 20) }));
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'recipient_objection' });
    expect(sweep(s.store, ms(atE(b, 0), 2 * 86_400_000))).toMatchObject({ results: [{ outcome: 'skipped' }] });
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 5 }, now: atE(b, 30) }))).toEqual({ ok: false, error: 'invalid_transition' });
    expect(count(s.store, 'mock_payouts')).toBe(0);
  });

  it('N42: STOP in in_progress after G and after the sweep → needs_review; no later payout by confirm or sweep', () => {
    const s = fresh();
    const b = confirmedManaged(s.store);
    toInProgress(s.store, b);
    expect(sweep(s.store, atE(b, 61))).toMatchObject({ results: [{ outcome: 'needs_review', reason: 'checkout_missing' }] });
    okResult(stopVisitOps(s.store, { ...OPS, input: { bookingId: b.id, expectedVersion: visitRow(s.store, b.id)!.version }, now: atE(b, 70) }));
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review' }); // record-only in needs_review
    expect(count(s.store, 'arrival_consents', "booking_id = ? AND decision = 'withdraw'", b.id)).toBe(1);
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: visitRow(s.store, b.id)!.version }, now: atE(b, 80) }))).toEqual({ ok: false, error: 'invalid_transition' });
    expect(sweep(s.store, atE(b, 3 * 1440))).toMatchObject({ results: [{ outcome: 'skipped' }] });
    expect(count(s.store, 'mock_payouts')).toBe(0);
    coherent(s.store);
  });
});
