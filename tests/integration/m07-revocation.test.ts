// M07 Batch 2 CP-4: revocation by state (RV, §C.5), generation binding and the composed revocation inside
// the M02 transaction (AUTH-M07-B2 §9). The eight required cases, N21, N22, N23, N53, N94, N96.
// Scratch databases only.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { DB_FILE_NAME, openStore, type Store } from '../../src/store/db.ts';
import { bookingViewFor } from '../../src/store/bookings.ts';
import {
  confirmVisit,
  disputeVisit,
  fileIncident,
  noShowVisit,
  revokeAuthorityInTx,
  sweepVisits,
} from '../../src/store/visits.ts';
import { stripToFixtureV6 } from '../support/fixture-v6.ts';
import { agreedPathB, confirmBooking, KEY2, KEY3, PLACES } from '../support/bookings.ts';
import {
  atE,
  atS,
  coherent,
  COMPANION,
  confirmedManaged,
  count,
  ledgerKinds,
  notices,
  okResult,
  type Scratch,
  scratchStore,
  settlementOf,
  steps,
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
const LI = 'p-li-daughter';
/** The composed M02 revocation exactly as the route runs it: one transaction, then the authorization row. */
function revoke(store: Store, now: Date, authId = 'ma-li-1', hooks?: Parameters<typeof revokeAuthorityInTx>[1]['hooks']) {
  store.transaction(() => {
    const r = revokeAuthorityInTx(store, { authorizationId: authId, managerId: LI, recipientId: 'r-li', now, hooks });
    store.setManagerAuthStatus(authId, 'revoked', r.at.toISOString());
  });
}
/** Generation B: a new active authorization of the same manager for the same recipient. */
function reauthorize(store: Store, id = 'ma-li-2') {
  store.transaction(() =>
    store.insertManagerAuth({ id, recipient_id: 'r-li', manager_account_id: LI, status: 'active', origin: 'demo_simulation', created_at: '2026-12-01T03:00:00.000Z', effective_at: '2026-12-01T03:00:00.000Z', revoked_at: null }),
  );
}
const bookingRow = (store: Store, id: string) => ({ ...(store.db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as object) });

describe('the eight required composed-revocation cases (AUTH-M07-B2 §9)', () => {
  it('1: after arrival but before S → the M06 U5 path is NOT attempted; M07 closes the visit authority_revoked with one release', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    steps.arrive(store, b, -20);
    revoke(store, atS(b, -10));
    expect(bookingRow(store, b.id)).toMatchObject({ status: 'confirmed', end_reason: null });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'authority_revoked' });
    expect(settlementOf(store, b.id)).toEqual({ outcome: 'release', basis: 'authority_revoked', decided_by: 'system' });
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
    expect(store.listManagerAuths().find((a) => a.id === 'ma-li-1')?.status).toBe('revoked');
    coherent(store);
  });

  it('2: after the arrival grant but before S → closed/authority_revoked, release', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    steps.arrive(store, b, -20);
    steps.grant(store, b, -15);
    revoke(store, atS(b, -10));
    expect(visitRow(store, b.id)).toMatchObject({ close_reason: 'authority_revoked' });
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
  });

  it('3: after an EARLY check-in but before S → needs_review/authority_revoked; no money', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    steps.arrive(store, b, -25);
    steps.grant(store, b, -20);
    steps.checkIn(store, b, -15);
    revoke(store, atS(b, -10));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'authority_revoked' });
    expect(ledgerKinds(store, b.id)).toEqual(['charge']);
    expect(count(store, 'visit_settlements')).toBe(0);
  });

  it('4: a scheduled booking revoked exactly at S → immediately closed/authority_revoked with release (DV-6); the M06 lapse audit is kept', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    revoke(store, atS(b, 0));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'authority_revoked', version: 1 });
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
    expect(store.auditEvents().filter((e) => e.operation === 'booking_authority_lapsed').map((e) => JSON.parse(e.detail))).toEqual([{ booking_id: b.id, phase: 'in_window' }]);
  });

  it('5: during review → needs_review/authority_lapsed; no auto-settle after D', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    revoke(store, atE(b, 30));
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'authority_lapsed' });
    expect(sweepVisits(store, { input: {}, now: atE(b, 3 * 1440) })).toMatchObject({ results: [{ outcome: 'skipped' }] });
    expect(count(store, 'mock_payouts')).toBe(0);
  });

  it('6: after settlement → visit, settlement and money unchanged (a closed visit is never written again)', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    okResult(confirmVisit(store, { actorId: LI, bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    const v = visitRow(store, b.id);
    revoke(store, atE(b, 60));
    expect(visitRow(store, b.id)).toEqual(v);
    expect(count(store, 'visit_settlements')).toBe(1);
    expect(count(store, 'mock_payouts')).toBe(1);
    expect(ledgerKinds(store, b.id)).toEqual(['charge']);
  });

  it('7: revoking generation B leaves a historical generation-A booking untouched (generation-specific binding)', () => {
    const { store } = fresh();
    const a = confirmedManaged(store); // bound to ma-li-1
    toInProgress(store, a);
    revoke(store, atS(a, 30)); // generation A: in_progress → needs_review/authority_revoked
    const historical = { booking: bookingRow(store, a.id), visit: visitRow(store, a.id) };
    reauthorize(store);
    const bB = confirmBooking(store, agreedPathB(store, { start: '2026-12-23T15:00' }), PLACES.homeLi, KEY3); // bound to ma-li-2
    expect(store.db.prepare('SELECT manager_auth_id FROM booking_authority WHERE booking_id = ?').get(bB.id)).toEqual({ manager_auth_id: 'ma-li-2' });
    const auditsBefore = store.auditEvents().length;
    revoke(store, atS(bB, 30), 'ma-li-2');
    expect({ booking: bookingRow(store, a.id), visit: visitRow(store, a.id) }).toEqual(historical);
    // security review L-2: no audit row of the generation-B revocation names the generation-A booking
    expect(store.auditEvents().slice(auditsBefore).filter((e) => e.detail.includes(a.id))).toEqual([]);
    expect(visitRow(store, bB.id)).toMatchObject({ close_reason: 'authority_revoked' });
    coherent(store);
  }, 20_000);

  it('8: an injected failure in the composed revocation rolls EVERYTHING back (M06 path, M07 path and the authorization row)', () => {
    const s = fresh();
    const { store } = s;
    const b = confirmedManaged(store);
    steps.arrive(store, b, -20);
    const boom = () => {
      throw new Error('injected fault');
    };
    expect(() => unchanged(s, () => revoke(store, atS(b, -10), 'ma-li-1', { afterVisitRevocation: boom }))).toThrow(/injected fault/);
    expect(store.listManagerAuths().find((a) => a.id === 'ma-li-1')?.status).toBe('active');
    expect(visitRow(store, b.id)).toMatchObject({ state: 'arrived' });
    expect(() => unchanged(s, () => revoke(store, atS(b, -10), 'ma-li-1', { afterStep: (step) => step === 'proposals' && boom() }))).toThrow(/injected fault/);
  });
});

describe('the revoked manager gets no new notice; the other eligible parties do', () => {
  it('a revocation that closes the visit notifies the companion only (the recipient is accountless)', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    steps.arrive(store, b, -20);
    const before = notices(store, b.id).length;
    revoke(store, atS(b, -10));
    expect(notices(store, b.id).slice(before)).toEqual([{ account_id: COMPANION, type: 'visit_released' }]);
  });
});

describe('generation binding (§C.5): N21, N53, N94, N96', () => {
  it('N21 / N53: a generation-B manager cannot confirm, dispute or report a no-show (404) but still reads the history (A1 unchanged); N94: their incident is never blocking', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    revoke(store, atE(b, 10)); // awaiting_review → needs_review/authority_lapsed
    reauthorize(store);
    const now = atE(b, 20);
    const s = opened.at(-1)!;
    expect(unchanged(s, () => confirmVisit(store, { actorId: LI, bookingId: b.id, input: { expectedVersion: 5 }, now }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => disputeVisit(store, { actorId: LI, bookingId: b.id, input: { expectedVersion: 5, reasonCode: 'other' }, now }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => noShowVisit(store, { actorId: LI, bookingId: b.id, input: { expectedVersion: 5 }, now }))).toEqual({ ok: false, error: 'not_found' });
    const view = bookingViewFor(store, store.getAccountState(LI)!, b.id, now);
    expect(view).toMatchObject({ booking_id: b.id, effective_status: 'needs_review' });
    expect((view as { visit: { actions_allowed: string[] } }).visit.actions_allowed).toEqual(['file_incident']);
    okResult(fileIncident(store, { actorId: LI, bookingId: b.id, input: { category: 'conduct_concern', severity: 'urgent' }, now }));
    expect(store.db.prepare('SELECT reporter_role, blocking FROM incidents WHERE booking_id = ?').get(b.id)).toEqual({ reporter_role: 'requester_history', blocking: 0 });
  });

  it('N96: a revoked manager WITHOUT current read access gets exactly the non-party 404 for every visit action and the view', () => {
    const s = fresh();
    const { store } = s;
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    revoke(store, atE(b, 10));
    const now = atE(b, 20);
    expect(bookingViewFor(store, store.getAccountState(LI)!, b.id, now)).toBeUndefined();
    for (const actorId of [LI, 'p-zhou']) {
      expect(unchanged(s, () => fileIncident(store, { actorId, bookingId: b.id, input: { category: 'other', severity: 'routine' }, now }))).toEqual({ ok: false, error: 'not_found' });
      expect(unchanged(s, () => confirmVisit(store, { actorId, bookingId: b.id, input: { expectedVersion: 5 }, now }))).toEqual({ ok: false, error: 'not_found' });
    }
  });
});

describe('N22: an unbound migrated v6 booking has no money actions; it ends only through the sweep, a STOP, an emergency or a moderator', () => {
  it('confirm and no-show are 404 for its requester; the sweep never auto-settles it (needs_review/authority_lapsed at D)', () => {
    const s = fresh();
    let store = s.store;
    const b: BookingRow = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    store.close();
    const file = join(s.dir, DB_FILE_NAME);
    stripToFixtureV6(file);
    const raw = new DatabaseSync(file);
    raw.prepare("UPDATE manager_authorizations SET effective_at = '2026-12-31T00:00:00.000Z' WHERE id = 'ma-li-1'").run();
    raw.close();
    store = openStore(s.dir);
    s.store = store;
    expect(store.db.prepare('SELECT relation FROM booking_authority WHERE booking_id = ?').get(b.id)).toEqual({ relation: 'unbound' });
    expect(noShowVisit(store, { actorId: LI, bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, 40) })).toEqual({ ok: false, error: 'not_found' });
    expect(sweepVisits(store, { input: {}, now: atE(b, 60) })).toMatchObject({ results: [{ outcome: 'settled', reason: 'no_visit' }] }); // release, never a payout
    expect(ledgerKinds(store, b.id)).toEqual(['charge', 'release']);
    expect(count(store, 'mock_payouts')).toBe(0);
  }, 20_000);
});
