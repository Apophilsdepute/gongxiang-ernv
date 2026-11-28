// M07 Batch 2 compatibility and SUPERSESSION evidence (AUTH-M07-B2 §10; OD-B2-2). The Batch 1 N89
// evidence (m07-m06-compat.test.ts) and its report are preserved unchanged: the accepted M06 hook
// `applyManagerRevocationInTx` still behaves exactly as in Batch 1 when called on its own. What
// changes in Batch 2 is the COMPOSED revocation (`revokeAuthorityInTx`, run by the M02 route), which
// adds the approved M07 matrix (OD-M7-23, DV-6) — recorded here with a comprehensive per-table delta.
// DV-2 refusals and exclusions are recorded here too. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { V7_TABLES } from '../../src/domain/fixture.ts';
import type { Store } from '../../src/store/db.ts';
import { applyManagerRevocationInTx, bookingViewFor, cancelBooking, opsVisitConsentItems, recordConsentOps, recordConsentSelf } from '../../src/store/bookings.ts';
import { revokeAuthorityInTx } from '../../src/store/visits.ts';
import { at, OPS } from '../support/bookings.ts';
import { atS, COMPANION, confirmedManaged, confirmedSelf, type Scratch, scratchStore, steps, unchanged } from '../support/visits-http.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function fresh() {
  const s = scratchStore();
  opened.push(s);
  return s;
}
type Rows = Record<string, Record<string, unknown>[]>;
const m07 = (store: Store): Rows => Object.fromEntries(V7_TABLES.map((t) => [t, (store.db.prepare(`SELECT * FROM ${t}`).all() as Record<string, unknown>[]).map((r) => ({ ...r }))]));
/** Every M07 table, compared row by row: removed and added rows (a changed row is one of each). */
function fullDelta(fn: () => unknown, store: Store) {
  const before = m07(store);
  fn();
  const after = m07(store);
  const out: Record<string, { removed: Record<string, unknown>[]; added: Record<string, unknown>[] }> = {};
  for (const t of V7_TABLES) {
    const b = new Set(before[t]!.map((r) => JSON.stringify(r)));
    const a = new Set(after[t]!.map((r) => JSON.stringify(r)));
    const removed = before[t]!.filter((r) => !a.has(JSON.stringify(r)));
    const added = after[t]!.filter((r) => !b.has(JSON.stringify(r)));
    if (removed.length || added.length) out[t] = { removed, added };
  }
  return out;
}
const strip = (rows: Record<string, unknown>[], keys: string[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))));

describe('the Batch 1 evidence still holds for the accepted M06 hook on its own', () => {
  it('applyManagerRevocationInTx alone, in the window: audit only, no M07 row (unchanged Batch 1 behaviour)', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    const d = fullDelta(() => store.transaction(() => applyManagerRevocationInTx(store, { managerId: 'p-li-daughter', recipientId: 'r-li', now: at('2026-12-21T15:10') })), store);
    expect(d).toEqual({});
    expect(store.db.prepare('SELECT status FROM bookings WHERE id = ?').get(b.id)).toEqual({ status: 'confirmed' });
  });
});

describe('Batch 2 supersession (OD-M7-23, DV-6): the COMPOSED revocation in the window — every changed M07 table', () => {
  it('visit_settlements +1, mock_ledger via cascade, visits +1 (closed/authority_revoked), mock_notifications +1 (companion only), demo_clock high-water raised; nothing else', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    const t = at('2026-12-21T15:10');
    const ledgerBefore = store.db.prepare('SELECT kind FROM mock_ledger_entries WHERE booking_id = ?').all(b.id).length;
    const d = fullDelta(
      () =>
        store.transaction(() => {
          const r = revokeAuthorityInTx(store, { authorizationId: 'ma-li-1', managerId: 'p-li-daughter', recipientId: 'r-li', now: t });
          store.setManagerAuthStatus('ma-li-1', 'revoked', r.at.toISOString());
        }),
      store,
    );
    expect(Object.keys(d).sort()).toEqual(['demo_clock', 'mock_notifications', 'visit_settlements', 'visits']);
    expect(d.visit_settlements).toEqual({ removed: [], added: [{ booking_id: b.id, outcome: 'release', basis: 'authority_revoked', decided_by: 'system', at: t.toISOString() }] });
    expect(strip(d.visits!.added, [])).toEqual([
      { booking_id: b.id, state: 'closed', version: 1, last_action: 'settle', last_actor: 'system', arrived_at: null, checked_in_at: null, checked_out_at: null, review_deadline: null, review_reason: null, closed_at: t.toISOString(), close_reason: 'authority_revoked', created_at: t.toISOString(), updated_at: t.toISOString() },
    ]);
    expect(d.visits!.removed).toEqual([]);
    expect(strip(d.mock_notifications!.added, ['id'])).toEqual([{ account_id: COMPANION, booking_id: b.id, type: 'visit_released', at: t.toISOString() }]);
    expect(d.demo_clock).toEqual({ removed: [{ id: 1, offset_ms: 0, high_water_ms: 0 }], added: [{ id: 1, offset_ms: 0, high_water_ms: t.getTime() }] });
    expect(store.db.prepare('SELECT kind FROM mock_ledger_entries WHERE booking_id = ? ORDER BY rowid').all(b.id).map((r) => (r as { kind: string }).kind)).toEqual(['charge', 'release']);
    expect(ledgerBefore).toBe(1);
    expect(store.db.prepare('SELECT status, version FROM bookings WHERE id = ?').get(b.id)).toEqual({ status: 'confirmed', version: b.version }); // the booking row is untouched
  });
});

describe('DV-2: once a visit row exists, M06 /cancel and prior-stage withdrawal are refused and the OPS list excludes the booking', () => {
  it('cancel → 409 visit_started; own-account withdrawal → visit_started; OPS withdrawal → visit_started; nothing written; M06 actions no longer offered', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    expect((bookingViewFor(s.store, s.store.getAccountState('p-wang')!, b.id, atS(b, -40)) as { actions_allowed: string[] }).actions_allowed).toContain('cancel');
    steps.arrive(s.store, b, -25); // arrival opens at A = S − 30 min, before the start
    const now = atS(b, -20);
    const version = b.version;
    expect(unchanged(s, () => cancelBooking(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: version }, now }))).toEqual({ ok: false, error: 'visit_started' });
    expect(unchanged(s, () => cancelBooking(s.store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: version }, now }))).toEqual({ ok: false, error: 'visit_started' });
    expect(unchanged(s, () => recordConsentSelf(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: version, decision: 'withdraw' }, now }))).toEqual({ ok: false, error: 'visit_started' });
    const view = bookingViewFor(s.store, s.store.getAccountState('p-wang')!, b.id, now) as { actions_allowed: string[] };
    expect(view.actions_allowed).not.toContain('cancel');
    expect(view.actions_allowed).not.toContain('consent_withdraw');
    const s2 = fresh();
    const b2 = confirmedManaged(s2.store);
    expect(opsVisitConsentItems(s2.store, atS(b2, -40)).map((x) => x.booking_id)).toEqual([b2.id]);
    steps.arrive(s2.store, b2, -25);
    expect(opsVisitConsentItems(s2.store, atS(b2, -20))).toEqual([]);
    expect(unchanged(s2, () => recordConsentOps(s2.store, { ...OPS, input: { bookingId: b2.id, expectedVersion: b2.version, decision: 'withdraw' }, now: atS(b2, -20) }))).toEqual({ ok: false, error: 'visit_started' });
  }, 20_000);
});
