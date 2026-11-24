// M06 T2 (Issue 9, OD-M6-5/16/17): a confirmed booking survives its proposal's ordinary
// time-based expiry; reservations, read access and cancellation stay safe; booked orders are
// frozen against every write path (B16). Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { getBooking, listLedger, meetingDetail } from '../../src/store/bookings.ts';
import { closeOrder, decideModerationCase, editOrder, submitOrder } from '../../src/store/orders.ts';
import { acceptProposal, counterProposal, createFromOrder, createFromProfile, orderReservedLive, withdrawProposal } from '../../src/store/proposals.ts';
import { agreedPathA, agreedPathB, at, cancel, CHEN_PROFILE, confirmBooking, consent, NOW, PLACES } from '../support/bookings.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-life-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
function refusedUnchanged(fn: () => { ok: boolean; error?: string }, error: string) {
  const before = snapshotOf(dir);
  expect(fn()).toMatchObject({ ok: false, error });
  expect(snapshotOf(dir)).toEqual(before);
}

describe('a confirmed booking survives its proposal’s expiry (Issue 9)', () => {
  it('Path B: after the start a new direct request lapses the old proposal; the booking stays confirmed with one charge', () => {
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    const after = at('2026-12-21T15:30');
    const n = createFromProfile(store, {
      actorId: 'p-li-daughter',
      profileId: CHEN_PROFILE,
      input: { recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-28T15:00', durationMin: 90, priceFen: 9000 },
      now: after,
    });
    expect(n.ok).toBe(true); // no duplicate_proposal: the old one lapsed (allowed by bk_freeze_proposal)
    expect(store.getProposal(id)).toMatchObject({ status: 'lapsed', close_reason: 'expired' });
    expect(getBooking(store, b.id)).toMatchObject({ status: 'confirmed' });
    expect(listLedger(store, b.id)).toHaveLength(1);
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: after }).ok).toBe(true); // in window
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: at('2026-12-21T16:30') }).ok).toBe(false); // after end
    refusedUnchanged(() => cancel(store, b.id, 'p-li-daughter', after), 'visit_started');
    expect(consent(store, b.id, 'withdraw', after)).toMatchObject({ ok: true, booking: { status: 'cancelled', end_reason: 'consent_withdrawn' } });
    expect(store.getProposal(id)).toMatchObject({ status: 'lapsed' }); // no second transition
  });

  it('Path A flexible order o-li-1: hidden from discovery after the start while the window is still open', () => {
    const c = createFromOrder(store, { actorId: 'p-chen', ref: FIXTURE_ORDER_REFS['o-li-1']!, input: { startLocal: '2026-12-20T14:30', durationMin: 90, priceFen: 6000 }, now: NOW });
    if (!c.ok) throw new Error(JSON.stringify(c));
    acceptProposal(store, { actorId: 'p-li-daughter', proposalId: c.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    confirmBooking(store, c.proposal.id, PLACES.homeLi);
    const after = at('2026-12-20T16:30'); // window runs to 12-22
    expect(orderReservedLive(store, 'o-li-1', after)).toBe(true); // a confirmed booking counts as reserved
  });

  it('booked proposals refuse counter and withdraw (409 booking_confirmed) with no write', () => {
    const id = agreedPathA(store);
    confirmBooking(store, id, PLACES.haidian);
    refusedUnchanged(() => counterProposal(store, { actorId: 'p-wang', proposalId: id, input: { expectedRevision: 1, durationMin: 90 }, now: NOW }), 'booking_confirmed');
    refusedUnchanged(() => withdrawProposal(store, { actorId: 'p-chen', proposalId: id, input: { expectedRevision: 1 }, now: NOW }), 'booking_confirmed');
  });

  it('cancellation before the start withdraws the still-agreed proposal and releases the reservation', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    expect(orderReservedLive(store, 'o-wang-1', NOW)).toBe(true);
    cancel(store, b.id, 'p-chen');
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', reserved: 0 });
    expect(orderReservedLive(store, 'o-wang-1', NOW)).toBe(false);
  });
});

describe('B16: a booked order is frozen on every write path', () => {
  it('edit and close are refused before any write (409 order_booked)', () => {
    const id = agreedPathA(store);
    confirmBooking(store, id, PLACES.haidian);
    const o = store.getOrder('o-wang-1')!;
    refusedUnchanged(() => editOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: o.revision, priceFen: 9000 }, now: NOW }), 'order_booked');
    refusedUnchanged(() => closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: o.revision }, now: NOW }), 'order_booked');
  });

  it('submit and moderation are unreachable for a booked order; a forced case is refused without any write', () => {
    const id = agreedPathA(store);
    confirmBooking(store, id, PLACES.haidian);
    const o = store.getOrder('o-wang-1')!;
    expect(submitOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: o.revision }, now: NOW }).ok).toBe(false);
    // Force an open case on the booked order (impossible through the app) and decide it.
    store.db.prepare("INSERT INTO order_screenings VALUES ('os-forced', 'o-wang-1', 99, 'x', 'hold_review', '[]', 'x')").run();
    store.db.prepare("INSERT INTO moderation_cases VALUES ('mc-forced', 'o-wang-1', 99, 'os-forced', 'review', 'open', NULL, NULL, NULL, NULL)").run();
    // A case can only target the order's current revision; this forced one does not, so the M03
    // rules refuse before any write. (The database backstop for the order UPDATE that a decision
    // would make — bk_freeze_order — is proven directly in bookings-sql-guards.)
    const before = snapshotOf(dir);
    const r = decideModerationCase(store, { actorId: 'p-moderator', caseId: 'mc-forced', input: { decision: 'reject', reasonCode: 'other_policy', orderRevision: 99 }, now: NOW });
    expect(r.ok).toBe(false); // M03 refuses (case_not_open: a booked order is published, never held)
    expect(snapshotOf(dir)).toEqual(before);
    expect(store.getCase('mc-forced')!.status).toBe('open');
  });

  it('after the booking is cancelled the order can be edited again', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    cancel(store, b.id, 'p-wang');
    const o = store.getOrder('o-wang-1')!;
    expect(editOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: o.revision, priceFen: 9000 }, now: NOW }).ok).toBe(true);
  });
});
