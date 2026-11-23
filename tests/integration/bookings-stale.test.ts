// M06 T2 (Blocker 2): no stale agreement becomes actionable because its booking row still says
// pending. Every refusal leaves the database byte-identical (BC-2). Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { decideVenue, recordConsentOps } from '../../src/store/bookings.ts';
import { closeOrder, editOrder } from '../../src/store/orders.ts';
import { counterProposal, withdrawProposal } from '../../src/store/proposals.ts';
import { acceptVenue, agreedPathA, agreedPathB, at, book, consent, fresh, NOW, OPS, pay, PLACES, reagree } from '../support/bookings.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-stale-'));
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

describe('stale pending bookings refuse every decision without writing', () => {
  it('counter after venue acceptance: venue/grant/refuse/pay all refused; the row still says pending', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    const p = store.getProposal(id)!;
    expect(counterProposal(store, { actorId: 'p-chen', proposalId: id, input: { expectedRevision: p.current_revision, priceFen: 9500 }, now: NOW }).ok).toBe(true);
    expect(fresh(store, b.id).status).toBe('pending');
    refusedUnchanged(() => consent(store, b.id, 'grant'), 'booking_unavailable');
    refusedUnchanged(() => consent(store, b.id, 'refuse'), 'booking_unavailable');
    refusedUnchanged(() => pay(store, b.id), 'booking_unavailable');
  });

  it('re-agreement at n+1 never revives the old booking; a new booking voids it as terms_changed in the same transaction', () => {
    const id = agreedPathB(store);
    const old = book(store, id, PLACES.homeLi);
    acceptVenue(store, old.id);
    consent(store, old.id, 'grant');
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    refusedUnchanged(() => pay(store, old.id), 'booking_unavailable');
    refusedUnchanged(() => recordConsentOps(store, { ...OPS, input: { bookingId: old.id, expectedVersion: fresh(store, old.id).version, decision: 'withdraw' }, now: NOW }), 'booking_unavailable');
    const nb = book(store, id, PLACES.homeLi);
    expect(fresh(store, old.id)).toMatchObject({ status: 'void', end_reason: 'terms_changed' });
    expect(nb.revision_no).toBe(2); // Path B agreed at revision 1; one counter → 2
    const voided = store.auditEvents().filter((e) => e.operation === 'booking_voided');
    expect(JSON.parse(voided.at(-1)!.detail)).toEqual({ booking_id: old.id, reason: 'terms_changed' });
  });

  it('withdrawn proposal, order edit (lapse) and expiry all make the booking stale', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    refusedUnchanged(() => consent(store, b.id, 'grant', at('2026-12-21T15:00')), 'booking_unavailable'); // expiry
    expect(withdrawProposal(store, { actorId: 'p-li-daughter', proposalId: id, input: { expectedRevision: 1 }, now: NOW }).ok).toBe(true);
    refusedUnchanged(() => consent(store, b.id, 'grant'), 'booking_unavailable');

    const a = agreedPathA(store);
    const ba = book(store, a, PLACES.haidian);
    const order = store.getOrder('o-wang-1')!;
    expect(editOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: order.revision, priceFen: 9000 }, now: NOW }).ok).toBe(true);
    refusedUnchanged(() => decideVenue(store, { actorId: 'p-chen', bookingId: ba.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'booking_unavailable');
  });

  it('a restricted requester blocks progress (venue, grant) but refusal still works', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => decideVenue(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'booking_unavailable');
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'active', reasonCode: null, since: 'x' });
    acceptVenue(store, b.id);
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => consent(store, b.id, 'grant'), 'booking_unavailable');
    expect(consent(store, b.id, 'refuse')).toMatchObject({ ok: true, booking: { status: 'void', end_reason: 'consent_refused' } });
  });

  it('duplicate decisions with the same expectedVersion are stale, never silent no-ops', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    expect(recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 2, decision: 'grant' }, now: NOW }).ok).toBe(true);
    refusedUnchanged(() => recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 2, decision: 'grant' }, now: NOW }), 'stale_version');
    refusedUnchanged(() => decideVenue(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'stale_version');
  });

  it('closing the order of a pending booking lapses the proposal; the booking is stale', () => {
    const a = agreedPathA(store);
    const b = book(store, a, PLACES.haidian);
    const order = store.getOrder('o-wang-1')!;
    expect(closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: order.revision }, now: NOW }).ok).toBe(true);
    refusedUnchanged(() => decideVenue(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'booking_unavailable');
  });
});
