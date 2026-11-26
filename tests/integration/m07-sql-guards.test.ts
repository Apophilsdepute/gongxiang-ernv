// M07 Batch 1 T2 (AUTH-M07-B1): database-level invariants of the fixture-v7 tables, exercised with
// DIRECT SQL that bypasses every domain rule (M07_PLAN.md §C.11, §D.3–§D.6; I1–I14). Negative tests
// N1–N20, N54, N56 (SQL part), N59, N66–N68, N71 and N95. Every forbidden statement must be refused
// by SQLite itself. Scratch databases only; all data fictional.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, cancel, confirmBooking, fresh, KEY3, NOW, PLACES } from '../support/bookings.ts';
import {
  advance,
  arrivalDecision,
  arrive,
  confirmedA,
  confirmedB,
  count,
  incident,
  one,
  refused,
  run,
  settle,
  tAt,
  toAwaitingReview,
  toDisputed,
  visitOf,
} from '../support/visits.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07-sql-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const T0 = '2026-12-01T09:00:00.000Z';
const insertPayout = (bookingId: string, o: { payee?: string; amount?: number; basis?: string; id?: string } = {}) => {
  const b = fresh(store, bookingId);
  run(
    store,
    'INSERT INTO mock_payouts (booking_id, id, payee_account_id, amount_fen, basis, at) VALUES (?, ?, ?, ?, ?, ?)',
    bookingId,
    o.id ?? 'po-00000000000000aa',
    o.payee ?? b.companion_account_id,
    o.amount ?? b.amount_fen,
    o.basis ?? 'requester_confirmed',
    tAt(b, 300),
  );
};
const insertRelease = (bookingId: string, atIso = T0) => {
  const b = fresh(store, bookingId);
  run(
    store,
    "INSERT INTO mock_ledger_entries (id, booking_id, kind, amount_fen, payer_account_id, idempotency_key, at) VALUES ('ml-00000000000000bb', ?, 'release', ?, ?, NULL, ?)",
    bookingId,
    b.amount_fen,
    b.requester_account_id,
    atIso,
  );
};

describe('I3/I4: one disposition; money rows need their settlement; release XOR payout', () => {
  it('N1: a payout without a settlement is refused (any payee, any amount)', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    refused(store, () => insertPayout(b.id), /invalid mock payout/);
    expect(count(store, 'mock_payouts')).toBe(0);
  });
  it('N2: release and payout never coexist (both orders)', () => {
    const a = confirmedA(store);
    toAwaitingReview(store, a);
    settle(store, a, 'requester_confirmed', 300);
    expect(count(store, 'mock_payouts', 'booking_id = ?', a.id)).toBe(1);
    refused(store, () => insertRelease(a.id), /invalid mock ledger entry/);
    const b = confirmedB(store);
    arrive(store, b, -10);
    arrivalDecision(store, b, 'refuse', -5);
    settle(store, b, 'arrival_refused', -5);
    expect(count(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'release'", b.id)).toBe(1);
    refused(store, () => insertPayout(b.id, { basis: 'moderator_payout' }), /invalid mock payout/);
    expect(coherenceProblems(store.db)).toEqual([]);
  });
  it('N3: a second settlement for the same booking is refused', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    settle(store, b, 'requester_confirmed', 300);
    refused(store, () => settle(store, b, 'moderator_release', 301), /invalid visit settlement|UNIQUE/);
    refused(store, () => run(store, "INSERT OR REPLACE INTO visit_settlements VALUES (?, 'release', 'moderator_release', 'x', ?)", b.id, tAt(b, 302)), /invalid visit settlement/);
    expect(count(store, 'visit_settlements')).toBe(1);
  });
  it('N4: no requester/auto payout while disputed; the moderator may decide', () => {
    const b = confirmedA(store);
    toDisputed(store, b);
    refused(store, () => settle(store, b, 'requester_confirmed', 300), /invalid visit settlement/);
    refused(store, () => settle(store, b, 'auto_window', 1700), /invalid visit settlement/);
    settle(store, b, 'moderator_payout', 400, 'p-moderator');
    expect(visitOf(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'moderator_payout' });
  });
  it('N5: a blocking open or triaged incident blocks requester and automatic payout; a non-blocking one does not', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    const id = incident(store, b, { blocking: 1 });
    refused(store, () => settle(store, b, 'requester_confirmed', 300), /invalid visit settlement/);
    run(store, "UPDATE incidents SET status = 'triaged', updated_at = ? WHERE id = ?", tAt(b, 160), id);
    refused(store, () => settle(store, b, 'requester_confirmed', 300), /invalid visit settlement/);
    refused(store, () => settle(store, b, 'auto_window', 1600), /invalid visit settlement/);
    run(store, "UPDATE incidents SET status = 'closed', updated_at = ? WHERE id = ?", tAt(b, 170), id);
    incident(store, b, { role: 'requester_history', reporter: b.requester_account_id, blocking: 0 });
    settle(store, b, 'requester_confirmed', 300);
    expect(visitOf(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed' });
  });
  it('auto_window needs D, REL and an active companion (time and authority in SQL, defence in depth)', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b); // D = check-out (100) + 1440
    refused(store, () => settle(store, b, 'auto_window', 1539), /invalid visit settlement/);
    run(store, "UPDATE account_status SET status = 'restricted' WHERE persona_id = ?", b.companion_account_id);
    refused(store, () => settle(store, b, 'auto_window', 1540), /invalid visit settlement/);
    run(store, "UPDATE account_status SET status = 'active' WHERE persona_id = ?", b.companion_account_id);
    settle(store, b, 'auto_window', 1540, 'system');
    expect(visitOf(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'auto_settled' });
  });
});

describe('I6/I7: closing needs settlement and money; closed visits are frozen', () => {
  it('N6: a visit cannot be closed (update or insert) without a settlement and its money row', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    refused(store, () => run(store, "UPDATE visits SET state = 'closed', close_reason = 'completed', closed_at = ?, version = version + 1, updated_at = ? WHERE booking_id = ?", tAt(b, 300), tAt(b, 300), b.id), /not a permitted write pattern/);
    const c = confirmedB(store);
    refused(store, () => run(store, "INSERT INTO visits (booking_id, state, version, last_action, last_actor, closed_at, close_reason, created_at, updated_at) VALUES (?, 'closed', 1, 'x', 'x', ?, 'no_visit', ?, ?)", c.id, tAt(c, 200), tAt(c, 200), tAt(c, 200)), /invalid new visit/);
  });
  it('N7: the cascade closes with the mapped reason; a closed visit can never change again', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    settle(store, b, 'requester_confirmed', 300);
    expect(visitOf(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed', last_action: 'settle' });
    refused(store, () => run(store, "UPDATE visits SET close_reason = 'moderator_release', version = version + 1, updated_at = ? WHERE booking_id = ?", tAt(b, 301), b.id), /not a permitted write pattern/);
    refused(store, () => run(store, "UPDATE visits SET state = 'awaiting_review', close_reason = NULL, closed_at = NULL, version = version + 1, updated_at = ? WHERE booking_id = ?", tAt(b, 301), b.id), /not a permitted write pattern|CHECK/);
  });
  it('N8: no dispute after a settlement; no dispute outside the disputed state', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    refused(store, () => run(store, "INSERT INTO disputes (booking_id, reason_code, status, opened_by, opened_at) VALUES (?, 'other', 'open', 'p-wang', ?)", b.id, tAt(b, 200)), /invalid dispute/);
    settle(store, b, 'requester_confirmed', 300);
    refused(store, () => run(store, "INSERT INTO disputes (booking_id, reason_code, status, opened_by, opened_at) VALUES (?, 'other', 'open', 'p-wang', ?)", b.id, tAt(b, 301)), /invalid dispute/);
  });
  it('a dispute is resolved only by its matching moderator settlement', () => {
    const b = confirmedA(store);
    toDisputed(store, b);
    refused(store, () => run(store, "UPDATE disputes SET status = 'resolved', resolution = 'payout', resolved_by = 'p-moderator', resolved_at = ? WHERE booking_id = ?", tAt(b, 400), b.id), /resolved only by its moderator settlement/);
    settle(store, b, 'moderator_release', 400, 'p-moderator');
    refused(store, () => run(store, "UPDATE disputes SET status = 'resolved', resolution = 'payout', resolved_by = 'p-moderator', resolved_at = ? WHERE booking_id = ?", tAt(b, 401), b.id), /resolved only by its moderator settlement/);
    run(store, "UPDATE disputes SET status = 'resolved', resolution = 'release', resolved_by = 'p-moderator', resolved_at = ? WHERE booking_id = ?", tAt(b, 401), b.id);
  });
});

describe('I1/I8: arrival consent and check-in', () => {
  it('N9: check-in (and confirmation) is refused unless the latest arrival decision is grant (P-08)', () => {
    const b = confirmedA(store);
    arrive(store, b, -10);
    refused(store, () => advance(store, b, 'arrival_confirmed', -9), /not a permitted write pattern/);
    refused(store, () => advance(store, b, 'in_progress', -9), /not a permitted write pattern|CHECK/);
    arrivalDecision(store, b, 'grant', -9);
    advance(store, b, 'arrival_confirmed', -9);
    arrivalDecision(store, b, 'withdraw', -8);
    refused(store, () => advance(store, b, 'in_progress', 0), /not a permitted write pattern/);
  });
  it('N10: arrival consent never from the companion, the manager, or OPS for a recipient with an account', () => {
    const a = confirmedA(store); // own-account recipient p-wang
    arrive(store, a, -10);
    refused(store, () => arrivalDecision(store, a, 'grant', -9, { method: 'self_account', actor: a.companion_account_id }), /recipient channel/);
    refused(store, () => arrivalDecision(store, a, 'grant', -9, { method: 'operator_simulation', actor: 'operator' }), /recipient channel/);
    const b = confirmedB(store); // accountless 李奶奶
    arrive(store, b, -10);
    refused(store, () => arrivalDecision(store, b, 'grant', -9, { method: 'self_account', actor: 'p-li-daughter' }), /recipient channel/);
    refused(store, () => arrivalDecision(store, b, 'grant', -9, { method: 'operator_simulation', actor: 'p-li-daughter' }), /recipient channel/);
    refused(store, () => arrivalDecision(store, b, 'grant', -9, { method: 'operator_simulation', actor: b.companion_account_id }), /recipient channel/);
    arrivalDecision(store, b, 'grant', -9);
    refused(store, () => run(store, "UPDATE arrival_consents SET decision = 'refuse' WHERE booking_id = ?", b.id), /append-only/);
  });
  it('arrival consent only for an open visit, in sequence', () => {
    const b = confirmedA(store);
    refused(store, () => arrivalDecision(store, b, 'grant', -9), /recipient channel/); // no visit yet
    arrive(store, b, -10);
    refused(store, () => run(store, "INSERT INTO arrival_consents (id, booking_id, seq, decision, method, actor, at) VALUES ('ac-00000000000000ff', ?, 2, 'grant', 'self_account', 'p-wang', ?)", b.id, tAt(b, -9)), /in sequence/);
  });
});

describe('DV-1/DV-2: the M06 paths are closed once a visit exists', () => {
  it('N11: U5 cancellation is refused after a visit exists (and its pre-visit release with it)', () => {
    const b = confirmedA(store);
    arrive(store, b, -10);
    refused(store, () => {
      run(store, "INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, 'release', 'party_cancel_early', 'p-wang', ?)", b.id, T0);
    }, /invalid visit settlement/);
    refused(store, () => run(store, "UPDATE bookings SET version = version + 1, updated_at = ?, status = 'cancelled', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T0, T0, b.id), /not a permitted write pattern/);
  });
  it('N12: a prior-stage consent row (withdraw) is refused once a visit exists', () => {
    const b = confirmedA(store);
    arrive(store, b, -10);
    refused(store, () =>
      run(
        store,
        "INSERT INTO visit_consents (id, booking_id, seq, revision_no, meeting_place_id, stage, decision, method, actor, at) VALUES ('vc-00000000000000ff', ?, ?, ?, ?, 'prior', 'withdraw', 'self_account', 'p-wang', ?)",
        b.id,
        b.consent_seq + 1,
        b.revision_no,
        b.meeting_place_id,
        tAt(b, -5),
      ), /recipient channel/);
  });
  it('U5 needs the matching pre-visit basis for its end reason', () => {
    const b = confirmedA(store);
    run(store, "INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, 'release', 'authority_revoked_prestart', 'system', ?)", b.id, T0);
    insertRelease(b.id);
    refused(store, () => run(store, "UPDATE bookings SET version = version + 1, updated_at = ?, status = 'cancelled', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T0, T0, b.id), /not a permitted write pattern/);
  });
  it('pre-visit bases respect their time conditions (party early ≥ 24 h, late < 24 h, nothing after the start)', () => {
    const b = confirmedA(store);
    refused(store, () => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'party_cancel_late', 'p-wang', ?)", b.id, tAt(b, -1440)), /invalid visit settlement/);
    refused(store, () => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'party_cancel_early', 'p-wang', ?)", b.id, tAt(b, -1439)), /invalid visit settlement/);
    refused(store, () => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'authority_revoked_prestart', 'system', ?)", b.id, tAt(b, 0)), /invalid visit settlement/);
    refused(store, () => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'consent_withdrawn_prior', 'p-wang', ?)", b.id, tAt(b, 120)), /invalid visit settlement/);
    store.db.exec('BEGIN');
    run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'party_cancel_late', 'p-wang', ?)", b.id, tAt(b, -1439));
    store.db.exec('ROLLBACK');
  });
  it('a booking closure needs a cancelled booking with a matching basis', () => {
    const b = confirmedA(store);
    refused(store, () => run(store, "INSERT INTO booking_closures VALUES (?, 'early', 0, 'requester', ?)", b.id, T0), /invalid booking closure/);
  });
});

describe('I11: the order freeze and its single system-close exception (N13, N14, N66–N68, N71)', () => {
  /** Path A books o-wang-1; returns the booking id. */
  const booked = () => confirmedA(store);
  const order = () => one<{ status: string; revision: number }>(store, "SELECT status, revision FROM orders WHERE id = 'o-wang-1'")!;
  const close = (rev = order().revision + 1, extra = '') =>
    run(store, `UPDATE orders SET status = 'closed', revision = ?, updated_at = ?${extra} WHERE id = 'o-wang-1'`, rev, '2026-12-20T00:00:00.000Z');
  it('N13/N66: while a visit is open no update at all is accepted, including the exact system close', () => {
    const b = booked();
    for (const set of ['price_fen = 9000', 'revision = revision + 1', "description = 'x'"]) {
      refused(store, () => run(store, `UPDATE orders SET ${set} WHERE id = 'o-wang-1'`), /order with a confirmed booking is frozen/);
    }
    refused(store, () => close(), /frozen/); // scheduled (no visit)
    toAwaitingReview(store, b);
    refused(store, () => close(), /frozen/); // visit open
  });
  it('N67/N68: after the visit closed, only the exact close is accepted: no other column, no skipped revision, no re-open', () => {
    const b = booked();
    toAwaitingReview(store, b);
    settle(store, b, 'requester_confirmed', 300);
    const rev = order().revision;
    refused(store, () => close(rev + 2), /frozen/);
    refused(store, () => close(rev + 1, ", price_fen = 9900"), /frozen/);
    refused(store, () => run(store, "UPDATE orders SET status = 'published', revision = revision + 1 WHERE id = 'o-wang-1'"), /frozen/);
    close(rev + 1);
    expect(order()).toEqual({ status: 'closed', revision: rev + 1 });
    refused(store, () => run(store, "UPDATE orders SET status = 'published', revision = revision + 1, updated_at = '2026-12-21T00:00:00.000Z' WHERE id = 'o-wang-1'"), /frozen/);
    refused(store, () => run(store, "UPDATE orders SET updated_at = '2026-12-21T00:00:00.000Z' WHERE id = 'o-wang-1'"), /frozen/);
  });
  it('N71: the close quantifies over every CONFIRMED booking of the order (a cancelled one never counts)', () => {
    const first = booked();
    cancel(store, first.id, 'p-wang'); // M06 path: marker → release → U5
    expect(fresh(store, first.id).status).toBe('cancelled');
    // M05 allows one reservation per order, so the order's next booking comes from a new proposal.
    const second = confirmBooking(store, agreedPathA(store, 'p-zhou'), PLACES.haidian, KEY3);
    refused(store, () => close(), /frozen/); // the new confirmed booking has no visit yet
    toAwaitingReview(store, second);
    refused(store, () => close(), /frozen/); // its visit is open
    settle(store, second, 'requester_confirmed', 300);
    close();
    expect(order().status).toBe('closed');
  });
});

describe('I13: bindings (N15, N16)', () => {
  it('N15: a binding is immutable', () => {
    const b = confirmedB(store);
    expect(one(store, 'SELECT relation, manager_auth_id, source FROM booking_authority WHERE booking_id = ?', b.id)).toEqual({ relation: 'manager', manager_auth_id: 'ma-li-1', source: 'at_creation' });
    refused(store, () => run(store, "UPDATE booking_authority SET manager_auth_id = NULL, relation = 'self' WHERE booking_id = ?", b.id), /immutable/);
    refused(store, () => run(store, "INSERT OR REPLACE INTO booking_authority VALUES (?, 'unbound', NULL, 'v7_backfill', ?)", b.id, T0), /invalid booking authority binding/);
  });
  it('N16: no binding to an inactive or another recipient’s authorization, no self binding for a manager', () => {
    const p = agreedPathB(store);
    const b = book(store, p, PLACES.homeLi);
    // A raw booking row without a binding (bypassing createBooking) for the binding guard itself.
    store.insertManagerAuth({ id: 'ma-li-other', recipient_id: 'r-wang', manager_account_id: 'p-li-daughter', status: 'pending', origin: 'demo_simulation', created_at: T0, effective_at: null, revoked_at: null });
    const raw = { ...fresh(store, b.id), id: 'bk-00000000000000aa', venue_accepted_at: null, venue_accepted_by: null };
    // the existing pending booking blocks a second live booking: void it first through the store path
    acceptVenue(store, b.id);
    run(store, "UPDATE bookings SET version = version + 1, updated_at = ?, status = 'void', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T0, T0, b.id);
    run(
      store,
      `INSERT INTO bookings (id, proposal_id, revision_no, recipient_id, requester_account_id, companion_account_id, meeting_place_id, start_local, start_min, end_min, duration_min, amount_fen, status, end_reason, version, consent_seq, venue_accepted_at, venue_accepted_by, created_at, updated_at, confirmed_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, 1, 0, NULL, NULL, ?, ?, NULL, NULL)`,
      raw.id, raw.proposal_id, raw.revision_no, raw.recipient_id, raw.requester_account_id, raw.companion_account_id, raw.meeting_place_id, raw.start_local, raw.start_min, raw.end_min, raw.duration_min, raw.amount_fen, T0, T0,
    );
    const bind = (relation: string, auth: string | null, source = 'at_creation') =>
      run(store, 'INSERT INTO booking_authority (booking_id, relation, manager_auth_id, source, bound_at) VALUES (?, ?, ?, ?, ?)', raw.id, relation, auth, source, T0);
    refused(store, () => bind('manager', 'ma-li-other'), /invalid booking authority binding/); // other recipient (pending)
    // isolate "another recipient": an ACTIVE authorization of the same manager, but for r-wang
    store.insertManagerAuth({ id: 'ma-li-wang', recipient_id: 'r-wang', manager_account_id: 'p-li-daughter', status: 'active', origin: 'demo_simulation', created_at: T0, effective_at: T0, revoked_at: null });
    refused(store, () => bind('manager', 'ma-li-wang'), /invalid booking authority binding/);
    refused(store, () => bind('self', null), /invalid booking authority binding/); // the manager is not the recipient
    refused(store, () => bind('unbound', null), /CHECK|invalid booking authority binding/); // unbound only by back-fill
    // adversarial review F4: the back-fill source is usable only during the v6→v7 upgrade, never at runtime
    refused(store, () => bind('unbound', null, 'v7_backfill'), /invalid booking authority binding/);
    refused(store, () => bind('manager', 'ma-li-1', 'v7_backfill'), /invalid booking authority binding/);
    // positive control (rolled back): the active ma-li-1 of THIS manager and recipient is accepted
    store.db.exec('BEGIN');
    bind('manager', 'ma-li-1');
    expect(count(store, 'booking_authority', 'booking_id = ?', raw.id)).toBe(1);
    store.db.exec('ROLLBACK');
    store.setManagerAuthStatus('ma-li-1', 'revoked', T0);
    refused(store, () => bind('manager', 'ma-li-1'), /invalid booking authority binding/); // inactive at creation
  });
});

describe('I12: the demo clock (N17)', () => {
  it('only moves forward and keeps exactly one row', () => {
    expect(one(store, 'SELECT * FROM demo_clock')).toEqual({ id: 1, offset_ms: 0, high_water_ms: 0 });
    run(store, 'UPDATE demo_clock SET offset_ms = 3600000, high_water_ms = 5');
    refused(store, () => run(store, 'UPDATE demo_clock SET offset_ms = 0'), /only moves forward/);
    refused(store, () => run(store, 'UPDATE demo_clock SET high_water_ms = 4'), /only moves forward/);
    refused(store, () => run(store, 'INSERT INTO demo_clock VALUES (1, 0, 0)'), /exactly one row/);
    refused(store, () => run(store, 'INSERT OR REPLACE INTO demo_clock VALUES (1, 0, 0)'), /exactly one row/);
    refused(store, () => run(store, 'INSERT INTO demo_clock VALUES (2, 0, 0)'), /exactly one row|CHECK/);
    resetToFixture(store, { actor: 'operator' });
    expect(one(store, 'SELECT * FROM demo_clock')).toEqual({ id: 1, offset_ms: 0, high_water_ms: 0 }); // reset: the only way back
  });
});

describe('I14: deletes only by the reset (N18)', () => {
  it('every M07 table refuses DELETE outside the reset lock; reset clears them and stays coherent', () => {
    const d = confirmedA(store);
    cancel(store, d.id, 'p-wang'); // a booking_closures row (party cancellation through the M06 path)
    const b = confirmBooking(store, agreedPathA(store, 'p-zhou'), PLACES.haidian, KEY3); // same order, new proposal
    toAwaitingReview(store, b);
    settle(store, b, 'requester_confirmed', 300);
    incident(store, b, { blocking: 0, post: 1, atMin: 400 });
    run(store, "INSERT INTO visit_late_records VALUES ('lr-00000000000000a1', ?, 'checkout_late', ?, ?)", b.id, b.companion_account_id, tAt(b, 400));
    run(store, "INSERT INTO mock_notifications VALUES ('nt-00000000000000a1', 'p-wang', ?, 'visit_completed', ?)", b.id, tAt(b, 400));
    const c = confirmedB(store);
    toDisputed(store, c); // a disputes row
    for (const t of ['booking_authority', 'visits', 'arrival_consents', 'visit_settlements', 'mock_payouts', 'incidents', 'demo_clock', 'disputes', 'booking_closures', 'visit_late_records', 'mock_notifications']) {
      expect(count(store, t), `${t} must hold a row so its delete guard really fires`).toBeGreaterThan(0);
      refused(store, () => run(store, `DELETE FROM ${t}`), /deleted only by the fixture reset/);
    }
    for (const [t, set] of [['mock_payouts', 'amount_fen = 1'], ['visit_settlements', "decided_by = 'x'"], ['incidents', "category = 'other'"]] as const) {
      refused(store, () => run(store, `UPDATE ${t} SET ${set}`), /append-only|immutable/);
    }
    resetToFixture(store, { actor: 'operator' });
    for (const t of ['booking_authority', 'visits', 'arrival_consents', 'visit_settlements', 'mock_payouts', 'incidents']) expect(count(store, t), t).toBe(0);
    expect(coherenceProblems(store.db)).toEqual([]);
  });
});

describe('N19/N20: closed-world v7 structure and coherence at open (OD-M7-26)', () => {
  const file = () => join(dir, 'demo.sqlite');
  const tamper = (sqls: string[]) => {
    if (store.db.isOpen) store.close();
    const db = new DatabaseSync(file(), { enableForeignKeyConstraints: true });
    try {
      for (const s of sqls) db.exec(s);
    } finally {
      db.close();
    }
  };
  for (const [label, sqls, pattern] of [
    ['an extra trigger on visits', ['CREATE TRIGGER sneaky AFTER UPDATE ON visits BEGIN SELECT 1; END'], /fixture-v7 schema mismatch.*unexpected trigger sneaky/],
    ['the cascade weakened', ['DROP TRIGGER vst_cascade', 'CREATE TRIGGER vst_cascade AFTER INSERT ON visit_settlements BEGIN SELECT 1; END'], /fixture-v7 schema mismatch.*vst_cascade differs/],
    ['the payout guard dropped', ['DROP TRIGGER mpo_insert_guard'], /missing mpo_insert_guard/],
    ['the M06 release guard restored to its v6 body', ['DROP TRIGGER ml_insert_guard', "CREATE TRIGGER ml_insert_guard BEFORE INSERT ON mock_ledger_entries BEGIN SELECT 1; END"], /fixture-v7 schema mismatch.*ml_insert_guard differs/],
    ['an extra index on visit_settlements', ['CREATE INDEX vst_extra ON visit_settlements (basis)'], /unexpected index vst_extra/],
    ['a case-variant M07 name', ['DROP TRIGGER vs_update_guard', 'CREATE TRIGGER VS_UPDATE_GUARD BEFORE UPDATE ON visits WHEN 0 BEGIN SELECT 1; END'], /fixture-v7 (schema mismatch|database is missing vs_update_guard)/],
  ] as const) {
    it(`N19: ${label} makes open refuse`, () => {
      tamper([...sqls]);
      expect(() => (store = openStore(dir))).toThrow(pattern);
      store = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-sql-x-'))); // for afterEach
    });
  }
  it('N20: an incoherent database (money row without its settlement) is refused at open, unchanged', () => {
    const b = confirmedA(store);
    tamper(['DROP TRIGGER ml_insert_guard']); // schema tamper to plant an orphan release …
    const db = new DatabaseSync(file());
    db.prepare("INSERT INTO mock_ledger_entries VALUES ('ml-00000000000000cc', ?, 'release', ?, ?, NULL, ?)").run(b.id, b.amount_fen, b.requester_account_id, T0);
    db.close();
    // … then restore the exact trigger from a fresh reference database: only the orphan row remains.
    const refDir = mkdtempSync(join(tmpdir(), 'gx-m07-ref-'));
    const ref = openStore(refDir);
    const sql = (ref.db.prepare("SELECT sql FROM sqlite_master WHERE name = 'ml_insert_guard'").get() as { sql: string }).sql;
    ref.close();
    rmSync(refDir, { recursive: true, force: true });
    tamper([sql]);
    expect(() => (store = openStore(dir))).toThrow(/M07 coherence check failed.*release_without_settlement/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-sql-x-')));
  });
});

describe('N54: requester confirmation needs an active requester account (SQL defence in depth)', () => {
  it('a restricted requester cannot be the basis of a requester_confirmed payout', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    run(store, "UPDATE account_status SET status = 'restricted' WHERE persona_id = ?", b.requester_account_id);
    refused(store, () => settle(store, b, 'requester_confirmed', 300), /invalid visit settlement/);
    expect(count(store, 'mock_payouts')).toBe(0);
  });
});

describe('N56 (SQL part): moderator payout needs every blocking incident triaged; release never blocked', () => {
  it('an untriaged blocking incident refuses moderator_payout but not moderator_release', () => {
    const a = confirmedA(store);
    toDisputed(store, a);
    const id = incident(store, a, { atMin: 250 });
    refused(store, () => settle(store, a, 'moderator_payout', 400, 'p-moderator'), /invalid visit settlement/);
    run(store, "UPDATE incidents SET status = 'triaged', updated_at = ? WHERE id = ?", tAt(a, 300), id);
    settle(store, a, 'moderator_payout', 400, 'p-moderator');
    expect(visitOf(store, a.id)).toMatchObject({ close_reason: 'moderator_payout' });
    const b = confirmedB(store);
    toDisputed(store, b);
    incident(store, b, { atMin: 250 });
    settle(store, b, 'moderator_release', 400, 'p-moderator');
    expect(count(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'release'", b.id)).toBe(1);
  });
});

describe('N59/N95: incident validity and blocking authority (IC-M7-2)', () => {
  it('N59: wrong post_settlement, a non-open initial status, or a backwards status change are refused', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    refused(store, () => incident(store, b, { post: 1, blocking: 0 }), /invalid incident/);
    refused(store, () => incident(store, b, { status: 'triaged' }), /invalid incident/);
    const id = incident(store, b);
    run(store, "UPDATE incidents SET status = 'closed', updated_at = ? WHERE id = ?", tAt(b, 200), id);
    refused(store, () => run(store, "UPDATE incidents SET status = 'open', updated_at = ? WHERE id = ?", tAt(b, 201), id), /only moves forward/);
    refused(store, () => run(store, "UPDATE incidents SET blocking = 0, status = 'closed', updated_at = ? WHERE id = ?", tAt(b, 201), id), /only moves forward|immutable/);
    settle(store, b, 'requester_confirmed', 300);
    refused(store, () => incident(store, b, { post: 0, blocking: 0, atMin: 400 }), /invalid incident/);
    refused(store, () => incident(store, b, { post: 1, blocking: 1, atMin: 400 }), /CHECK|invalid incident/);
    incident(store, b, { post: 1, blocking: 0, atMin: 400 }); // after settlement: allowed, financially inert
  });
  it('N59: the reporter must match the role (recipient channel, companion, OPS only for accountless)', () => {
    const a = confirmedA(store);
    refused(store, () => incident(store, a, { role: 'recipient', reporter: 'p-li-daughter' }), /invalid incident/);
    refused(store, () => incident(store, a, { role: 'operator_for_recipient', reporter: 'operator' }), /invalid incident/);
    refused(store, () => incident(store, a, { role: 'companion', reporter: 'p-zhou' }), /invalid incident/);
    incident(store, a, { role: 'recipient', reporter: 'p-wang' });
    const b = confirmedB(store);
    incident(store, b, { role: 'operator_for_recipient', reporter: 'operator' });
  });
  it('N95: a re-authorized manager (generation B) cannot file a blocking report on a booking bound to generation A', () => {
    const b = confirmedB(store); // bound to ma-li-1
    store.setManagerAuthStatus('ma-li-1', 'revoked', T0);
    store.insertManagerAuth({ id: 'ma-li-2', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active', origin: 'demo_simulation', created_at: T0, effective_at: T0, revoked_at: null });
    refused(store, () => incident(store, b, { role: 'requester', reporter: 'p-li-daughter', blocking: 1 }), /invalid incident/);
    refused(store, () => incident(store, b, { role: 'requester', reporter: 'p-li-daughter', blocking: 0 }), /invalid incident/);
    refused(store, () => incident(store, b, { role: 'requester_history', reporter: 'p-li-daughter', blocking: 1 }), /invalid incident/);
    incident(store, b, { role: 'requester_history', reporter: 'p-li-daughter', blocking: 0 }); // non-blocking history report (OD-M7-31)
    expect(count(store, 'incidents', 'blocking = 1')).toBe(0);
  });
});

describe('vs guards: permitted visit write patterns only', () => {
  it('a visit needs a confirmed, bound booking; versions step by one; timestamps never move back', () => {
    const p = agreedPathB(store);
    const pending = book(store, p, PLACES.homeLi, undefined, NOW);
    refused(store, () => arrive(store, pending, -10), /invalid new visit/);
    const b = confirmedA(store);
    arrive(store, b, -10);
    refused(store, () => arrive(store, b, -9), /invalid new visit|UNIQUE/);
    arrivalDecision(store, b, 'grant', -9);
    refused(store, () => run(store, "UPDATE visits SET state = 'arrival_confirmed', version = version + 2, updated_at = ? WHERE booking_id = ?", tAt(b, -9), b.id), /not a permitted write pattern/);
    refused(store, () => run(store, "UPDATE visits SET state = 'arrival_confirmed', version = version + 1, updated_at = ? WHERE booking_id = ?", tAt(b, -20), b.id), /not a permitted write pattern/);
    refused(store, () => run(store, "UPDATE visits SET arrived_at = ?, version = version + 1, updated_at = ? WHERE booking_id = ?", tAt(b, -5), tAt(b, -5), b.id), /not a permitted write pattern/);
    advance(store, b, 'arrival_confirmed', -9);
    refused(store, () => advance(store, b, 'awaiting_review', -8), /not a permitted write pattern|CHECK/); // no skipping
  });
  it('late records only for a visit and only by its companion; notifications only to party accounts', () => {
    const b = confirmedA(store);
    refused(store, () => run(store, "INSERT INTO visit_late_records VALUES ('lr-00000000000000aa', ?, 'checkout_late', ?, ?)", b.id, b.companion_account_id, T0), /invalid late record/);
    arrive(store, b, -10);
    refused(store, () => run(store, "INSERT INTO visit_late_records VALUES ('lr-00000000000000aa', ?, 'checkout_late', 'p-zhou', ?)", b.id, T0), /invalid late record/);
    run(store, "INSERT INTO visit_late_records VALUES ('lr-00000000000000aa', ?, 'checkout_late', ?, ?)", b.id, b.companion_account_id, T0);
    refused(store, () => run(store, "INSERT INTO mock_notifications VALUES ('nt-00000000000000aa', 'p-zhou', ?, 'visit_checked_in', ?)", b.id, T0), /party account/);
    refused(store, () => run(store, "INSERT INTO mock_notifications VALUES ('nt-00000000000000aa', 'p-li-recipient', ?, 'visit_checked_in', ?)", b.id, T0), /party account/);
    run(store, "INSERT INTO mock_notifications VALUES ('nt-00000000000000aa', 'p-wang', ?, 'visit_checked_in', ?)", b.id, T0);
  });
});

it('fixture-v7 seeds only the demo-clock row and every new database is coherent', () => {
  for (const t of ['booking_authority', 'visits', 'arrival_consents', 'visit_settlements', 'mock_payouts', 'booking_closures', 'disputes', 'incidents', 'visit_late_records', 'mock_notifications']) {
    expect(count(store, t), t).toBe(0);
  }
  expect(count(store, 'demo_clock')).toBe(1);
  expect(coherenceProblems(store.db)).toEqual([]);
  // The confirmed booking path still works under the stricter guards (IC-M7-1).
  const b = confirmBooking(store, agreedPathB(store), PLACES.homeLi);
  expect(b.status).toBe('confirmed');
});

describe('fresh-review regressions (M07 B1 AI code and security reviews)', () => {
  it('security F1: PRAGMA ignore_check_constraints cannot book a release basis as a payout (guards re-check the mapping)', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    store.close();
    const db = new DatabaseSync(join(dir, 'demo.sqlite'), { enableForeignKeyConstraints: true });
    db.exec('PRAGMA ignore_check_constraints = ON');
    try {
      expect(() => db.prepare("INSERT INTO visit_settlements VALUES (?, 'payout', 'companion_no_show', 'x', ?)").run(b.id, tAt(b, 300))).toThrow(/invalid visit settlement/);
      expect(() => db.prepare("INSERT INTO visit_settlements VALUES (?, 'payout', 'moderator_release', 'x', ?)").run(b.id, tAt(b, 300))).toThrow(/invalid visit settlement/);
      expect(() => db.prepare("INSERT INTO visit_settlements VALUES (?, 'release', 'bogus_basis', 'x', ?)").run(b.id, tAt(b, 300))).toThrow(/invalid visit settlement/);
      expect((db.prepare('SELECT count(*) AS n FROM visit_settlements').get() as { n: number }).n).toBe(0);
    } finally {
      db.close();
    }
    store = openStore(dir);
  });
  it('security F1: any row that bypassed a CHECK constraint makes the next open refuse (integrity_check)', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    settle(store, b, 'requester_confirmed', 300);
    store.close();
    const db = new DatabaseSync(join(dir, 'demo.sqlite'), { enableForeignKeyConstraints: true });
    db.exec('PRAGMA ignore_check_constraints = ON');
    // blocking AND post-settlement violates the table CHECK only (adversarial probe P11): it commits …
    db.prepare(
      "INSERT INTO incidents VALUES ('in-00000000000000c1', ?, ?, 'companion', 'other', 'urgent', 'open', 1, 1, ?, ?)",
    ).run(b.id, b.companion_account_id, tAt(b, 400), tAt(b, 400));
    db.close();
    // … and the next open refuses the database instead of trusting it.
    expect(() => (store = openStore(dir))).toThrow(/integrity check failed/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-sql-x-')));
  });
  it('security F2 / code review 2: an unexpected trigger on a table the M07 guards read makes open refuse', () => {
    for (const [tbl, sql] of [
      ['account_status', "CREATE TRIGGER sticky BEFORE UPDATE ON account_status WHEN NEW.status = 'restricted' BEGIN SELECT RAISE(IGNORE); END"],
      ['manager_authorizations', "CREATE TRIGGER sticky BEFORE UPDATE ON manager_authorizations WHEN NEW.status = 'revoked' BEGIN SELECT RAISE(IGNORE); END"],
      ['recipient_profiles', 'CREATE TRIGGER sticky AFTER UPDATE ON recipient_profiles BEGIN SELECT 1; END'],
    ] as const) {
      if (store.db.isOpen) store.close();
      const db = new DatabaseSync(join(dir, 'demo.sqlite'));
      db.exec(sql);
      db.close();
      expect(() => openStore(dir), tbl).toThrow(/fixture-v7 schema mismatch.*unexpected trigger sticky/);
      const db2 = new DatabaseSync(join(dir, 'demo.sqlite'));
      db2.exec('DROP TRIGGER sticky');
      db2.close();
      store = openStore(dir); // clean again
    }
  });
});
