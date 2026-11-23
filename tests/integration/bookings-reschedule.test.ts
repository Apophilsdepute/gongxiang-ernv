// M06 T2: OD-M6-4 Option D end to end (M06_PLAN.md §6; C4). Layer (a) is the SQL insert guard
// (see bookings-sql-guards); this file proves the domain refusals and the store-level layer (b):
// the second recipient decline ends the proposal atomically. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { createBooking, decideVenue } from '../../src/store/bookings.ts';
import { createFromProfile, orderReservedLive } from '../../src/store/proposals.ts';
import { acceptVenue, agreedPathA, agreedPathB, at, book, CHEN_PROFILE, confirmBooking, consent, fresh, NOW, PLACES, reagree } from '../support/bookings.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-resched-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
const tryBook = (proposalId: string, place: string = PLACES.homeLi) => {
  const p = store.getProposal(proposalId)!;
  return createBooking(store, { actorId: p.requester_account_id, proposalId, input: { expectedRevision: p.current_revision, meetingPlaceId: place }, now: NOW });
};
function refusedUnchanged(fn: () => { ok: boolean; error?: string }, error: string) {
  const before = snapshotOf(dir);
  expect(fn()).toMatchObject({ ok: false, error });
  expect(snapshotOf(dir)).toEqual(before);
}
function declined(id: string, decision: 'refuse' | 'withdraw' = 'refuse') {
  const b = book(store, id, PLACES.homeLi);
  acceptVenue(store, b.id);
  if (decision === 'withdraw') consent(store, b.id, 'grant');
  expect(consent(store, b.id, decision).ok).toBe(true);
  return fresh(store, b.id);
}

describe('Option D (approved classroom-demo policy)', () => {
  it('D-1: the declined revision can never be booked again', () => {
    const id = agreedPathB(store);
    declined(id);
    expect(store.getProposal(id)!.status).toBe('agreed'); // one decline keeps the agreement
    refusedUnchanged(() => tryBook(id), 'recipient_declined');
  });

  it('D-2b: a price-only change of ANY amount is refused', () => {
    const id = agreedPathB(store);
    declined(id);
    for (const price of [9100, 20000, 2000]) {
      reagree(store, id, 'p-li-daughter', 'p-chen', { priceFen: price });
      refusedUnchanged(() => tryBook(id), 'reschedule_required');
    }
  });

  it('D-2: a start-time OR duration change allows one rescheduled booking; fresh venue and consent are required', () => {
    const id = agreedPathB(store);
    declined(id);
    reagree(store, id, 'p-li-daughter', 'p-chen', { durationMin: 60 });
    const r = tryBook(id);
    expect(r).toMatchObject({ ok: true, booking: { status: 'pending', venue_accepted_at: null, consent_seq: 0, duration_min: 60 } });
  });

  it('D-2c: only ONE rescheduling opportunity; retries on that same revision stay allowed (venue decline does not count)', () => {
    const id = agreedPathB(store);
    declined(id);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const r2 = book(store, id, PLACES.homeLi);
    expect(decideVenue(store, { actorId: 'p-chen', bookingId: r2.id, input: { expectedVersion: 1, decision: 'decline' }, now: NOW }).ok).toBe(true);
    expect(tryBook(id).ok).toBe(true); // a retry on r2 after a venue decline
    const live = store.db.prepare("SELECT id FROM bookings WHERE proposal_id = ? AND status = 'pending'").get(id) as { id: string };
    expect(decideVenue(store, { actorId: 'p-chen', bookingId: live.id, input: { expectedVersion: 1, decision: 'decline' }, now: NOW }).ok).toBe(true);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-23T15:00' });
    refusedUnchanged(() => tryBook(id), 'reschedule_used');
  });

  it('D-3 (layer b): the second decline ends the proposal atomically, frees the Path B slot; a third booking is refused', () => {
    const id = agreedPathB(store);
    declined(id);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const second = declined(id, 'withdraw'); // a withdrawal counts as a decline
    expect(second).toMatchObject({ status: 'void', end_reason: 'consent_withdrawn' });
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', reserved: 0 });
    const ev = store.auditEvents().filter((e) => e.operation === 'proposal_withdrawn').at(-1)!;
    expect(JSON.parse(ev.detail)).toMatchObject({ proposal_id: id, by: 'system', reason: 'recipient_declined_twice' });
    refusedUnchanged(() => tryBook(id), 'booking_unavailable'); // the proposal is terminal
    // Path B slot freed: a new direct request by the authorized requester succeeds.
    const n = createFromProfile(store, {
      actorId: 'p-li-daughter',
      profileId: CHEN_PROFILE,
      input: { recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-23T15:00', durationMin: 90, priceFen: 9000 },
      now: NOW,
    });
    expect(n.ok).toBe(true);
  });

  it('D-3 Path A: the second decline releases the reservation; re-listing only through the unchanged isListable', () => {
    const a = agreedPathA(store);
    const d1 = book(store, a, PLACES.haidian);
    acceptVenue(store, d1.id);
    consent(store, d1.id, 'refuse');
    // o-wang-1 is a FIXED order: a start change is impossible, so a duration change reschedules.
    reagree(store, a, 'p-wang', 'p-chen', { durationMin: 90 });
    expect(orderReservedLive(store, 'o-wang-1', NOW)).toBe(true);
    const d2 = book(store, a, PLACES.haidian);
    acceptVenue(store, d2.id);
    consent(store, d2.id, 'refuse');
    expect(store.getProposal(a)!.status).toBe('withdrawn');
    expect(orderReservedLive(store, 'o-wang-1', NOW)).toBe(false);
    expect(FIXTURE_ORDER_REFS['o-wang-1']).toBeDefined();
  });

  it('venue declines never count; withdrawal of a CONFIRMED visit before the start ends the proposal (no revival)', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    expect(consent(store, b.id, 'withdraw')).toMatchObject({ ok: true, booking: { status: 'cancelled', end_reason: 'consent_withdrawn' } });
    expect(store.getProposal(id)!.status).toBe('withdrawn');
    refusedUnchanged(() => tryBook(id, PLACES.haidian), 'booking_unavailable');
  });

  it('a second decline whose proposal has already lapsed at the start makes no second transition', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    // inside the visit window the withdrawal cancels and the proposal is lapsed as expired (no withdraw)
    expect(consent(store, b.id, 'withdraw', at('2026-12-19T10:30'))).toMatchObject({ ok: true, booking: { status: 'cancelled' } });
    expect(store.getProposal(id)).toMatchObject({ status: 'lapsed', close_reason: 'expired' });
  });
});
