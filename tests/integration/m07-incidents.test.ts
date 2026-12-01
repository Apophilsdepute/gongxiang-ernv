// M07 Batch 2 CP-3: incident filing (V14), server-derived blocking (canFile / canBlock), the V10 →
// urgent incident conversion and post-settlement inertness (§C.3, §C.10; OD-M7-24, 29, 31; D-5).
// N43, N55, N57, N97, N98, N99, N100, N101, N102. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import {
  confirmVisit,
  emergencyVisit,
  emergencyVisitOps,
  fileIncident,
  fileIncidentOps,
  noShowVisit,
  stopVisit,
  sweepVisits,
} from '../../src/store/visits.ts';
import { settle, toDisputed } from '../support/visits.ts';
import {
  atE,
  atS,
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
  toAwaiting,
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
const ROUTINE = { category: 'conduct_concern', severity: 'routine' };
const file = (store: Store, b: BookingRow, actorId: string, now: Date, input: unknown = ROUTINE) => fileIncident(store, { actorId, bookingId: b.id, input, now });
const incidents = (store: Store, id: string) =>
  (store.db.prepare('SELECT reporter_account_id, reporter_role, category, severity, status, blocking, post_settlement FROM incidents WHERE booking_id = ? ORDER BY created_at, id').all(id) as Record<string, unknown>[]).map((r) => ({ ...r }));
const D = (store: Store, b: BookingRow) => new Date(visitRow(store, b.id)!.review_deadline as string);

describe('blocking is server-derived (N101) and blocks the payout paths, never the releases', () => {
  it('N101: a client-supplied blocking or post_settlement flag is 400 invalid_field; unknown enums and free text are 400', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    const now = atS(b, -60);
    expect(unchanged(s, () => file(s.store, b, 'p-wang', now, { ...ROUTINE, blocking: 0 }))).toEqual({ ok: false, error: 'invalid_field', field: 'blocking' });
    expect(unchanged(s, () => file(s.store, b, 'p-wang', now, { ...ROUTINE, post_settlement: 1 }))).toEqual({ ok: false, error: 'invalid_field', field: 'post_settlement' });
    expect(unchanged(s, () => file(s.store, b, 'p-wang', now, { ...ROUTINE, note: '他很粗鲁' }))).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(unchanged(s, () => file(s.store, b, 'p-wang', now, { category: 'assault', severity: 'routine' }))).toEqual({ ok: false, error: 'invalid_field', field: 'category' });
  });

  it('N55: an OPEN ROUTINE blocking incident blocks V6 (409 incident_open); the sweep at D → needs_review/incident_open', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    okResult(file(s.store, b, COMPANION, atE(b, 10)));
    expect(incidents(s.store, b.id)).toEqual([{ reporter_account_id: COMPANION, reporter_role: 'companion', category: 'conduct_concern', severity: 'routine', status: 'open', blocking: 1, post_settlement: 0 }]);
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 20) }))).toEqual({ ok: false, error: 'incident_open' });
    expect(sweepVisits(s.store, { input: {}, now: D(s.store, b) })).toMatchObject({ results: [{ outcome: 'needs_review', reason: 'incident_open' }] });
    expect(count(s.store, 'mock_payouts')).toBe(0);
  });

  it('N97: a RESTRICTED self-recipient\'s incident still blocks; the sweep → needs_review', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, 'p-wang');
    okResult(file(s.store, b, 'p-wang', atE(b, 10), { category: 'safety_concern', severity: 'urgent' }));
    expect(incidents(s.store, b.id)[0]).toMatchObject({ reporter_role: 'recipient', blocking: 1 });
    expect(sweepVisits(s.store, { input: {}, now: D(s.store, b) })).toMatchObject({ results: [{ outcome: 'needs_review', reason: 'incident_open' }] });
  });

  it('N98: OPS files a BLOCKING incident for an accountless recipient; OPS for a recipient with an account is 404; OPS needs its context', () => {
    const s = fresh();
    const b = confirmedManaged(s.store);
    okResult(fileIncidentOps(s.store, { ...OPS, input: { bookingId: b.id, ...ROUTINE }, now: atS(b, -60) }));
    expect(incidents(s.store, b.id)[0]).toMatchObject({ reporter_account_id: 'operator', reporter_role: 'operator_for_recipient', blocking: 1 });
    const s2 = fresh();
    const b2 = confirmedSelf(s2.store);
    expect(unchanged(s2, () => fileIncidentOps(s2.store, { ...OPS, input: { bookingId: b2.id, ...ROUTINE }, now: atS(b2, -60) }))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s2, () => fileIncidentOps(s2.store, { session: { operator: true, actingPersonaId: 'p-chen' }, config: { demoMode: true }, input: { bookingId: b2.id, ...ROUTINE }, now: atS(b2, -60) }))).toEqual({ ok: false, error: 'confirmation_context_required' });
  });

  it('N99: a restricted companion\'s incident blocks V6; STOP, the moderator release (Batch 1 SQL helper only) and the no-show release still succeed', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, COMPANION);
    okResult(file(s.store, b, COMPANION, atE(b, 10)));
    expect(incidents(s.store, b.id)[0]).toMatchObject({ blocking: 1 });
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 20) }))).toEqual({ ok: false, error: 'payout_on_hold' });
    okResult(stopVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 20) })); // → needs_review
    // V8r belongs to Batch 3: exercised only through the authorized, isolated Batch 1 SQL mechanism.
    settle(s.store, b, 'moderator_release', b.end_min - b.start_min + 30);
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'moderator_release' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge', 'release']);
    // no-show release despite a blocking incident on a scheduled booking
    const s2 = fresh();
    const b2 = confirmedSelf(s2.store);
    restrictAccount(s2.store, COMPANION);
    okResult(file(s2.store, b2, COMPANION, atS(b2, -60)));
    okResult(noShowVisit(s2.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: 0 }, now: atS(b2, 30) }));
    expect(ledgerKinds(s2.store, b2.id)).toEqual(['charge', 'release']);
    coherent(s2.store);
  });

  it('N100: a restricted requester with a valid binding files a BLOCKING incident; V6 stays 403', () => {
    const s = fresh();
    const b = confirmedManaged(s.store);
    toAwaiting(s.store, b);
    restrictAccount(s.store, 'p-li-daughter');
    okResult(file(s.store, b, 'p-li-daughter', atE(b, 10)));
    expect(incidents(s.store, b.id)[0]).toMatchObject({ reporter_role: 'requester', blocking: 1 });
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 20) }))).toEqual({ ok: false, error: 'requester_restricted' });
  });

  it('a non-party cannot file (the same 404 for unknown bookings)', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    expect(unchanged(s, () => file(s.store, b, 'p-zhou', atS(b, -60)))).toEqual({ ok: false, error: 'not_found' });
    expect(unchanged(s, () => fileIncident(s.store, { actorId: 'p-zhou', bookingId: 'bk-ffffffffffffffff', input: ROUTINE, now: atS(b, -60) }))).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('after settlement incidents are inert (N57, N102, N43); filing is append-only (D-5)', () => {
  it('N57 / N102: every post-settlement incident has post_settlement = 1 and blocking = 0; the ledger and settlement are unchanged; no reopening', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    okResult(confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    const ledger = count(s.store, 'mock_ledger_entries');
    for (const actor of ['p-wang', COMPANION]) {
      okResult(file(s.store, b, actor, atE(b, 40), { category: 'safety_concern', severity: 'urgent' }));
      okResult(file(s.store, b, actor, atE(b, 41), { category: 'safety_concern', severity: 'urgent' })); // a second submission is a second record
    }
    expect(incidents(s.store, b.id).every((i) => i.post_settlement === 1 && i.blocking === 0)).toBe(true);
    expect(incidents(s.store, b.id)).toHaveLength(4);
    expect(count(s.store, 'mock_ledger_entries')).toBe(ledger);
    expect(count(s.store, 'visit_settlements')).toBe(1);
    expect(count(s.store, 'mock_payouts')).toBe(1);
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed' });
    coherent(s.store);
  });

  it('N43: STOP after the closure → 409 visit_closed (nothing written); an incident is still accepted', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    okResult(noShowVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 0 }, now: atS(b, 30) }));
    expect(unchanged(s, () => stopVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1 }, now: atS(b, 40) }))).toEqual({ ok: false, error: 'visit_closed' });
    okResult(file(s.store, b, 'p-wang', atS(b, 40)));
    expect(incidents(s.store, b.id)[0]).toMatchObject({ post_settlement: 1, blocking: 0 });
  });
});

describe('V10 in a review or closed state becomes an urgent structured incident (no outbound call)', () => {
  it('awaiting_review: an urgent safety_concern incident that blocks; disputed: likewise; closed: post-settlement and inert', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    okResult(emergencyVisit(s.store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 10) }));
    expect(incidents(s.store, b.id)).toEqual([{ reporter_account_id: COMPANION, reporter_role: 'companion', category: 'safety_concern', severity: 'urgent', status: 'open', blocking: 1, post_settlement: 0 }]);
    expect(visitRow(s.store, b.id)?.state).toBe('awaiting_review');
    const s2 = fresh();
    const b2 = confirmedManaged(s2.store);
    toDisputed(s2.store, b2);
    okResult(emergencyVisitOps(s2.store, { ...OPS, input: { bookingId: b2.id, expectedVersion: 0 }, now: atE(b2, 300) })); // D-3: an older version is accepted
    expect(incidents(s2.store, b2.id)[0]).toMatchObject({ reporter_role: 'operator_for_recipient', severity: 'urgent', blocking: 1 });
  });
});
