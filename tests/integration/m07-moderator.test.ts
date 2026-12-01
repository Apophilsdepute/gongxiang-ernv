// M07 Batch 3 T1 (AUTH-M07-B3): V8p moderator payout, V8r moderator release and V15 incident triage/close
// at the store level (§C.4, §C.10, §D.5; OD-M7-9, OD-M7-28, OD-M7-29). N35 (store), N36, N38, N56, the
// N99 moderator-path release, replay, authority, rollback, order close and notices. Scratch databases
// only. Additional moderator grants and the conflict-of-interest case are created by direct SQL (the
// fixture grants only p-moderator); nothing here touches the owner's data.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import {
  checkOutVisit,
  confirmVisit,
  disputeVisit,
  fileIncident,
  moderatorIncidentAction,
  moderatorQueue,
  moderatorResolveVisit,
  stopVisit,
  sweepVisits,
} from '../../src/store/visits.ts';
import {
  atE,
  coherent,
  COMPANION,
  confirmedManaged,
  confirmedSelf,
  count,
  ledgerKinds,
  notices,
  okResult,
  restrictAccount,
  type Scratch,
  scratchStore,
  settlementOf,
  toAwaiting,
  toInProgress,
  unchanged,
  visitRow,
} from '../support/visits-http.ts';

const MOD = 'p-moderator';
const opened: Scratch[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function fresh() {
  const s = scratchStore();
  opened.push(s);
  return s;
}
const ms = (d: Date, delta: number) => new Date(d.getTime() + delta);
const ver = (store: Store, b: BookingRow) => visitRow(store, b.id)!.version;
const resolve = (store: Store, b: BookingRow, outcome: unknown, now: Date, actorId: string | null = MOD, expectedVersion: unknown = ver(store, b)) =>
  moderatorResolveVisit(store, { actorId, bookingId: b.id, input: { expectedVersion, outcome }, now });
const incident = (store: Store, id: string, action: 'triage' | 'close', now: Date, actorId: string | null = MOD, input: unknown = {}) =>
  moderatorIncidentAction(store, { actorId, incidentId: id, action, input, now });
const grant = (store: Store, personaId: string) =>
  store.db.prepare("INSERT INTO role_grants (persona_id, role, origin, granted_at) VALUES (?, 'moderator', 'fixture_seed', '2026-11-01T00:00:00.000Z')").run(personaId);
const disputeRow = (store: Store, id: string) => store.db.prepare('SELECT * FROM disputes WHERE booking_id = ?').get(id) as Record<string, unknown> | undefined;
const payoutRow = (store: Store, id: string) => store.db.prepare('SELECT payee_account_id, amount_fen, basis FROM mock_payouts WHERE booking_id = ?').get(id) as Record<string, unknown> | undefined;
const audits = (store: Store, op: string) =>
  (store.db.prepare('SELECT actor, detail FROM audit_events WHERE operation = ? ORDER BY rowid').all(op) as { actor: string; detail: string }[]).map((r) => ({ actor: r.actor, ...JSON.parse(r.detail) }));
const incidentRow = (store: Store, id: string) => ({ ...(store.db.prepare('SELECT * FROM incidents WHERE id = ?').get(id) as Record<string, unknown>) });
const orderStatus = (store: Store, id: string) => (store.db.prepare('SELECT status FROM orders WHERE id = ?').get(id) as { status: string }).status;

/** Path A (self, order-origin): awaiting review, then disputed by 王阿姨 (version 5). */
function disputed(s: Scratch) {
  const b = confirmedSelf(s.store);
  toAwaiting(s.store, b);
  okResult(disputeVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'service_not_provided' }, now: atE(b, 10) }));
  return b;
}
/** Path A: in progress, then STOP by the recipient's own account → needs_review/recipient_stopped (no dispute; version 4). */
function needsReview(s: Scratch) {
  const b = confirmedSelf(s.store);
  toInProgress(s.store, b);
  okResult(stopVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 3 }, now: atE(b, -30) }));
  expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'recipient_stopped' });
  return b;
}
function okInc(r: ReturnType<typeof moderatorIncidentAction>) {
  if (!r.ok) throw new Error(`incident action refused: ${JSON.stringify(r)}`);
  return r;
}
function fileBy(store: Store, b: BookingRow, actorId: string, severity: 'urgent' | 'routine', now: Date) {
  return okResult(fileIncident(store, { actorId, bookingId: b.id, input: { category: 'conduct_concern', severity }, now }), 'incident').incidentId!;
}

describe('V8p moderator payout and V8r moderator release from both review states', () => {
  it('V8p on a disputed visit: full amount to the companion, closed/moderator_payout, the dispute resolved (payout), order closed, notices and audit', () => {
    const s = fresh();
    const b = disputed(s);
    const booked = () => s.store.db.prepare('SELECT * FROM proposals WHERE id = ?').get(b.proposal_id);
    const bookedBefore = booked();
    // §D.5 ordering evidence: the system order close must find the dispute ALREADY resolved (review Info-4)
    s.store.db.exec(
      `CREATE TEMP TRIGGER zz_order_after_dispute BEFORE UPDATE OF status ON main.orders WHEN NEW.status = 'closed'
         AND EXISTS (SELECT 1 FROM main.disputes WHERE booking_id = '${b.id}' AND status <> 'resolved')
       BEGIN SELECT RAISE(ABORT, 'order closed before the dispute was resolved'); END;`,
    );
    const r = okResult(resolve(s.store, b, 'payout', atE(b, 60)));
    s.store.db.exec('DROP TRIGGER zz_order_after_dispute');
    expect(booked()).toEqual(bookedBefore); // the booked proposal stays frozen through the system order close
    expect(r).toEqual({ ok: true, bookingId: b.id });
    expect(settlementOf(s.store, b.id)).toEqual({ outcome: 'payout', basis: 'moderator_payout', decided_by: MOD });
    expect(payoutRow(s.store, b.id)).toEqual({ payee_account_id: COMPANION, amount_fen: b.amount_fen, basis: 'moderator_payout' });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge']);
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'moderator_payout', version: 6, last_action: 'settle', last_actor: MOD });
    expect(disputeRow(s.store, b.id)).toMatchObject({ status: 'resolved', resolution: 'payout', resolved_by: MOD, reason_code: 'service_not_provided', opened_by: 'p-wang' });
    expect(orderStatus(s.store, 'o-wang-1')).toBe('closed');
    // the eligible parties only (the moderator is never a party): dispute_resolved, then visit_settled
    expect(notices(s.store, b.id).slice(-4)).toEqual([
      { account_id: COMPANION, type: 'dispute_resolved' },
      { account_id: 'p-wang', type: 'dispute_resolved' },
      { account_id: COMPANION, type: 'visit_settled' },
      { account_id: 'p-wang', type: 'visit_settled' },
    ]);
    expect(count(s.store, 'mock_notifications', 'account_id = ?', MOD)).toBe(0);
    expect(audits(s.store, 'moderator_resolution')).toEqual([
      { actor: MOD, booking_id: b.id, outcome: 'payout', basis: 'moderator_payout', dispute: 'resolved', companion_restricted: 0 },
    ]);
    expect(audits(s.store, 'visit_closed').at(-1)).toEqual({ actor: MOD, booking_id: b.id, basis: 'moderator_payout', outcome: 'payout' });
    coherent(s.store);
  });

  it('V8r on a disputed visit: the full charge released to the requester, closed/moderator_release, the dispute resolved (release)', () => {
    const s = fresh();
    const b = disputed(s);
    okResult(resolve(s.store, b, 'release', atE(b, 60)));
    expect(settlementOf(s.store, b.id)).toEqual({ outcome: 'release', basis: 'moderator_release', decided_by: MOD });
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge', 'release']);
    expect(s.store.db.prepare("SELECT amount_fen, payer_account_id FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'").get(b.id)).toEqual({ amount_fen: b.amount_fen, payer_account_id: 'p-wang' });
    expect(payoutRow(s.store, b.id)).toBeUndefined();
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'moderator_release', version: 6 });
    expect(disputeRow(s.store, b.id)).toMatchObject({ status: 'resolved', resolution: 'release', resolved_by: MOD });
    expect(notices(s.store, b.id).slice(-2).map((n) => n.type)).toEqual(['visit_released', 'visit_released']);
    coherent(s.store);
  });

  it('needs_review WITHOUT a dispute: payout and release work and never invent a dispute row', () => {
    for (const outcome of ['payout', 'release'] as const) {
      const s = fresh();
      const b = needsReview(s);
      okResult(resolve(s.store, b, outcome, atE(b, 30)));
      expect(disputeRow(s.store, b.id)).toBeUndefined();
      expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: `moderator_${outcome}`, version: 5 });
      expect(ledgerKinds(s.store, b.id)).toEqual(outcome === 'payout' ? ['charge'] : ['charge', 'release']);
      expect(notices(s.store, b.id).some((n) => n.type === 'dispute_resolved')).toBe(false);
      expect(audits(s.store, 'moderator_resolution')).toEqual([{ actor: MOD, booking_id: b.id, outcome, basis: `moderator_${outcome}`, dispute: 'none', companion_restricted: 0 }]);
      coherent(s.store);
    }
  });

  it('a managed (profile-origin) booking: release goes to the manager who paid; there is no order to close', () => {
    const s = fresh();
    const b = confirmedManaged(s.store);
    toAwaiting(s.store, b);
    okResult(disputeVisit(s.store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'conduct_concern' }, now: atE(b, 5) }));
    okResult(resolve(s.store, b, 'release', atE(b, 20)));
    expect(s.store.db.prepare("SELECT payer_account_id FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'").get(b.id)).toEqual({ payer_account_id: 'p-li-daughter' });
    // the accountless recipient never gets a notice
    expect(new Set(notices(s.store, b.id).slice(-4).map((n) => n.account_id))).toEqual(new Set([COMPANION, 'p-li-daughter']));
    coherent(s.store);
  });

  it('OD-M7-28: a restricted companion may receive a moderator payout, with the structured audit flag; a release records 0', () => {
    for (const outcome of ['payout', 'release'] as const) {
      const s = fresh();
      const b = confirmedSelf(s.store);
      toInProgress(s.store, b);
      restrictAccount(s.store, COMPANION);
      // a restricted companion's check-out goes to needs_review/companion_restricted (OD-M7-21)
      okResult(checkOutVisit(s.store, { actorId: COMPANION, bookingId: b.id, input: { expectedVersion: 3 }, now: atE(b, -1) }));
      expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'companion_restricted' });
      okResult(resolve(s.store, b, outcome, atE(b, 30)));
      if (outcome === 'payout') expect(payoutRow(s.store, b.id)).toEqual({ payee_account_id: COMPANION, amount_fen: b.amount_fen, basis: 'moderator_payout' });
      expect(audits(s.store, 'moderator_resolution').at(-1)).toMatchObject({ outcome, companion_restricted: outcome === 'payout' ? 1 : 0 });
      coherent(s.store);
    }
  });
});

describe('N56 (domain) and blocking incidents: an OPEN blocking incident blocks the moderator payout only', () => {
  for (const severity of ['routine', 'urgent'] as const) {
    it(`an open blocking ${severity} incident → payout 409 incident_open (no write); release allowed; after triage the payout succeeds and the incident stays triaged`, () => {
      const s = fresh();
      const b = disputed(s);
      const inc = fileBy(s.store, b, COMPANION, severity, atE(b, 15));
      expect(incidentRow(s.store, inc)).toMatchObject({ blocking: 1, status: 'open', post_settlement: 0 });
      expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 60)))).toEqual({ ok: false, error: 'incident_open' });
      // release is never blocked (§C.10) — prove it on an identical scratch copy
      const s2 = fresh();
      const b2 = disputed(s2);
      fileBy(s2.store, b2, COMPANION, severity, atE(b2, 15));
      okResult(resolve(s2.store, b2, 'release', atE(b2, 60)));
      expect(visitRow(s2.store, b2.id)).toMatchObject({ state: 'closed', close_reason: 'moderator_release' });
      coherent(s2.store);
      // triage, then payout
      okInc(incident(s.store, inc, 'triage', atE(b, 61)));
      okResult(resolve(s.store, b, 'payout', atE(b, 62)));
      expect(settlementOf(s.store, b.id)).toMatchObject({ basis: 'moderator_payout' });
      // a settlement never changes an incident's status (AUTH-M07-B3 §6)
      expect(incidentRow(s.store, inc)).toMatchObject({ status: 'triaged', blocking: 1, post_settlement: 0 });
      coherent(s.store);
    });
  }

  it('a NON-blocking open incident is not a financial hold (OD-M7-32, L-M7-12): the payout proceeds', () => {
    const s = fresh();
    const b = disputed(s);
    // A non-blocking pre-settlement incident (the requester_history role, as for generation-B or unbound
    // requesters, N94/N95) inserted directly within the accepted inc_insert_guard rules (test-only).
    s.store.db
      .prepare(
        `INSERT INTO incidents (id, booking_id, reporter_account_id, reporter_role, category, severity, status, blocking, post_settlement, created_at, updated_at)
         VALUES ('in-00000000000000aa', ?, 'p-wang', 'requester_history', 'other', 'urgent', 'open', 0, 0, ?, ?)`,
      )
      .run(b.id, atE(b, 20).toISOString(), atE(b, 20).toISOString());
    okResult(resolve(s.store, b, 'payout', atE(b, 60)));
    expect(incidentRow(s.store, 'in-00000000000000aa')).toMatchObject({ status: 'open', blocking: 0 });
    coherent(s.store);
  });

  it('N99 (moderator path): a restricted companion\'s blocking incident blocks V6; the moderator RELEASE still succeeds', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const inc = fileBy(s.store, b, COMPANION, 'routine', atE(b, 5));
    restrictAccount(s.store, COMPANION);
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }))).toMatchObject({ ok: false });
    // the sweep after D sends it to needs_review (incident_open); the moderator then releases it
    const D = new Date(visitRow(s.store, b.id)!.review_deadline as string);
    expect(sweepVisits(s.store, { input: { bookingId: b.id }, now: ms(D, 1) })).toMatchObject({ ok: true, results: [{ booking_id: b.id }] });
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'needs_review' });
    expect(unchanged(s, () => resolve(s.store, b, 'payout', ms(D, 2)))).toEqual({ ok: false, error: 'incident_open' });
    okResult(resolve(s.store, b, 'release', ms(D, 3)));
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge', 'release']);
    expect(incidentRow(s.store, inc)).toMatchObject({ status: 'open' });
    coherent(s.store);
  });
});

describe('strict body and binary outcome (N36); version and state refusals write nothing', () => {
  it('only {expectedVersion, outcome ∈ payout|release}; amounts, payees, splits, actors and extra fields → 400 invalid_field', () => {
    const s = fresh();
    const b = disputed(s);
    const bad: [unknown, string][] = [
      [{ expectedVersion: 5, outcome: 'partial' }, 'outcome'],
      [{ expectedVersion: 5, outcome: 'split' }, 'outcome'],
      [{ expectedVersion: 5, outcome: 'refund' }, 'outcome'],
      [{ expectedVersion: 5, outcome: 'PAYOUT' }, 'outcome'],
      [{ expectedVersion: 5, outcome: null }, 'outcome'],
      [{ expectedVersion: 5, outcome: ['payout'] }, 'outcome'],
      [{ expectedVersion: 5, outcome: 'payout', amountFen: 1 }, 'body'],
      [{ expectedVersion: 5, outcome: 'payout', payee: 'p-zhou' }, 'body'],
      [{ expectedVersion: 5, outcome: 'payout', actorId: 'p-wang' }, 'body'],
      [{ expectedVersion: 5, outcome: 'payout', role: 'moderator' }, 'body'],
      [{ expectedVersion: 5, outcome: 'payout', split: { payout: 50, release: 50 } }, 'body'],
      [{ outcome: 'payout' }, 'body'],
      [{ expectedVersion: 5 }, 'body'],
      [{ expectedVersion: -1, outcome: 'payout' }, 'expectedVersion'],
      [{ expectedVersion: 5.5, outcome: 'payout' }, 'expectedVersion'],
      [{ expectedVersion: '5', outcome: 'payout' }, 'expectedVersion'],
      [null, 'body'],
      [[], 'body'],
      ['payout', 'body'],
    ];
    for (const [input, field] of bad) {
      expect(unchanged(s, () => moderatorResolveVisit(s.store, { actorId: MOD, bookingId: b.id, input, now: atE(b, 60) })), JSON.stringify(input)).toEqual({ ok: false, error: 'invalid_field', field });
    }
  });

  it('stale and future versions → 409 stale_version; non-review states → invalid_transition; unknown or malformed ids → 404', () => {
    const s = fresh();
    const b = disputed(s);
    expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 60), MOD, 4))).toEqual({ ok: false, error: 'stale_version' });
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60), MOD, 6))).toEqual({ ok: false, error: 'stale_version' });
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60), MOD, 0))).toEqual({ ok: false, error: 'stale_version' });
    for (const id of ['bk-ffffffffffffffff', 'BK-1', '../x', '']) {
      expect(unchanged(s, () => moderatorResolveVisit(s.store, { actorId: MOD, bookingId: id, input: { expectedVersion: 5, outcome: 'payout' }, now: atE(b, 60) }))).toEqual({ ok: false, error: 'not_found' });
    }
    const s2 = fresh();
    const b2 = confirmedSelf(s2.store);
    expect(unchanged(s2, () => resolve(s2.store, b2, 'release', atE(b2, -200), MOD, 0))).toEqual({ ok: false, error: 'invalid_transition' }); // scheduled
    toAwaiting(s2.store, b2);
    expect(unchanged(s2, () => resolve(s2.store, b2, 'payout', atE(b2, 5)))).toEqual({ ok: false, error: 'invalid_transition' }); // awaiting_review
    // a visit already settled by the participant → visit_settled (never a second disposition)
    okResult(confirmVisit(s2.store, { actorId: 'p-wang', bookingId: b2.id, input: { expectedVersion: 4 }, now: atE(b2, 6) }));
    for (const outcome of ['payout', 'release']) {
      for (const v of [4, 5, 6]) expect(unchanged(s2, () => resolve(s2.store, b2, outcome, atE(b2, 7), MOD, v))).toEqual({ ok: false, error: 'visit_settled' });
    }
    coherent(s2.store);
  });
});

describe('exact moderator replay (AUTH-M07-B3 §7)', () => {
  it('the same moderator, outcome and predecessor version → 200 read-only replay; a different moderator, outcome or version → 409 visit_settled', () => {
    const s = fresh();
    const b = disputed(s);
    grant(s.store, 'p-zhou');
    okResult(resolve(s.store, b, 'payout', atE(b, 60), MOD, 5));
    expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 61), MOD, 5))).toEqual({ ok: true, bookingId: b.id, replay: true, noop: true });
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 61), MOD, 5))).toEqual({ ok: false, error: 'visit_settled' });
    expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 61), 'p-zhou', 5))).toEqual({ ok: false, error: 'visit_settled' });
    for (const v of [0, 4, 6, 7]) expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 61), MOD, v))).toEqual({ ok: false, error: 'visit_settled' });
    // a participant confirmation on the moderator-closed visit is never a replay
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 5 }, now: atE(b, 61) }))).toMatchObject({ ok: false });
    // the replay needs CURRENT authority: after a restriction it is the non-moderator 404
    restrictAccount(s.store, MOD);
    expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 62), MOD, 5))).toEqual({ ok: false, error: 'not_found' });
    expect(count(s.store, 'visit_settlements')).toBe(1);
    expect(count(s.store, 'mock_payouts')).toBe(1);
    expect(audits(s.store, 'moderator_resolution')).toHaveLength(1);
    coherent(s.store);
  });
});

describe('moderator authority (N35 at the store; re-read inside the transaction)', () => {
  it('no persona, participants, an ungranted account, a restricted moderator and a removed grant all get the identical 404 and write nothing', () => {
    const s = fresh();
    const b = disputed(s);
    for (const actorId of [null, 'p-wang', COMPANION, 'p-li-daughter', 'p-zhou', 'p-zhao', 'operator', 'OPS', 'system', '']) {
      expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60), actorId))).toEqual({ ok: false, error: 'not_found' });
    }
    restrictAccount(s.store, MOD);
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60)))).toEqual({ ok: false, error: 'not_found' });
    restrictAccount(s.store, MOD, 'active');
    s.store.db.prepare("DELETE FROM role_grants WHERE persona_id = ? AND role = 'moderator'").run(MOD); // a removed grant (direct SQL)
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60)))).toEqual({ ok: false, error: 'not_found' });
    expect(count(s.store, 'visit_settlements')).toBe(0);
  });

  it('a moderator who is a party to the booking (here the companion) gets 403 conflict_of_interest (the M03 precedent)', () => {
    const s = fresh();
    const b = disputed(s);
    grant(s.store, COMPANION);
    expect(unchanged(s, () => resolve(s.store, b, 'payout', atE(b, 60), COMPANION))).toEqual({ ok: false, error: 'conflict_of_interest' });
    const inc = fileBy(s.store, b, 'p-wang', 'routine', atE(b, 20));
    expect(unchanged(s, () => incident(s.store, inc, 'triage', atE(b, 60), COMPANION))).toEqual({ ok: false, error: 'conflict_of_interest' });
    grant(s.store, 'p-wang'); // the requester (and recipient's own account)
    expect(unchanged(s, () => resolve(s.store, b, 'release', atE(b, 60), 'p-wang'))).toEqual({ ok: false, error: 'conflict_of_interest' });
  });
});

describe('a failure anywhere in a moderator resolution rolls EVERYTHING back', () => {
  it('an injected failure at the notices step leaves settlement, money, visit, dispute, order, audit and the clock unchanged', () => {
    const s = fresh();
    const b = disputed(s);
    s.store.db.exec("CREATE TEMP TRIGGER zz_fail BEFORE INSERT ON mock_notifications BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    try {
      unchanged(s, () => expect(() => resolve(s.store, b, 'payout', atE(b, 60))).toThrow(/injected/));
    } finally {
      s.store.db.exec('DROP TRIGGER zz_fail');
    }
    expect(disputeRow(s.store, b.id)).toMatchObject({ status: 'open', resolution: null });
    expect(orderStatus(s.store, 'o-wang-1')).not.toBe('closed');
    okResult(resolve(s.store, b, 'payout', atE(b, 60)));
    coherent(s.store);
  });
});

describe('V15 incident triage and close (open → triaged → closed only)', () => {
  it('triage then close; repeats, reverse, reopen and direct open → closed are 409 invalid_transition with no write; identity is immutable', () => {
    const s = fresh();
    const b = disputed(s);
    const inc = fileBy(s.store, b, COMPANION, 'urgent', atE(b, 15));
    const before = incidentRow(s.store, inc);
    expect(unchanged(s, () => incident(s.store, inc, 'close', atE(b, 20)))).toEqual({ ok: false, error: 'invalid_transition' });
    expect(okInc(incident(s.store, inc, 'triage', atE(b, 20)))).toEqual({ ok: true, incidentId: inc, bookingId: b.id });
    expect(unchanged(s, () => incident(s.store, inc, 'triage', atE(b, 21)))).toEqual({ ok: false, error: 'invalid_transition' });
    okInc(incident(s.store, inc, 'close', atE(b, 22)));
    expect(unchanged(s, () => incident(s.store, inc, 'close', atE(b, 23)))).toEqual({ ok: false, error: 'invalid_transition' });
    expect(unchanged(s, () => incident(s.store, inc, 'triage', atE(b, 23)))).toEqual({ ok: false, error: 'invalid_transition' });
    const after = incidentRow(s.store, inc);
    expect(after).toEqual({ ...before, status: 'closed', updated_at: after.updated_at });
    expect(after.updated_at as string >= (before.updated_at as string)).toBe(true);
    expect(audits(s.store, 'incident_triaged')).toEqual([{ actor: MOD, incident_id: inc, booking_id: b.id, from: 'open', to: 'triaged' }]);
    expect(audits(s.store, 'incident_closed')).toEqual([{ actor: MOD, incident_id: inc, booking_id: b.id, from: 'triaged', to: 'closed' }]);
    // no money and no visit change
    expect(ledgerKinds(s.store, b.id)).toEqual(['charge']);
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'disputed', version: 5 });
    coherent(s.store);
  });

  it('the effective time is never earlier than the incident\'s own timestamp (a backwards request clock is floored)', () => {
    const s = fresh();
    const b = disputed(s);
    // An incident stamped LATER than the persisted high-water and every booking timestamp (direct SQL,
    // within inc_insert_guard), so only the incident's own floor can lift the effective time (review Low-2).
    const future = atE(b, 500).toISOString();
    s.store.db
      .prepare(
        `INSERT INTO incidents (id, booking_id, reporter_account_id, reporter_role, category, severity, status, blocking, post_settlement, created_at, updated_at)
         VALUES ('in-00000000000000bb', ?, 'p-wang', 'requester_history', 'other', 'routine', 'open', 0, 0, ?, ?)`,
      )
      .run(b.id, future, future);
    okInc(incident(s.store, 'in-00000000000000bb', 'triage', atE(b, -500)));
    expect(incidentRow(s.store, 'in-00000000000000bb')).toMatchObject({ status: 'triaged', created_at: future, updated_at: future });
  });

  it('body exactly {}; unknown, malformed and non-moderator requests → 404 / 400 with no write', () => {
    const s = fresh();
    const b = disputed(s);
    const inc = fileBy(s.store, b, COMPANION, 'routine', atE(b, 15));
    for (const input of [{ status: 'closed' }, { to: 'triaged' }, { blocking: 0 }, { severity: 'routine' }, null, [], 'x']) {
      expect(unchanged(s, () => incident(s.store, inc, 'triage', atE(b, 20), MOD, input)), JSON.stringify(input)).toMatchObject({ ok: false, error: 'invalid_field' });
    }
    for (const id of ['in-ffffffffffffffff', 'IN-1', 'in-123', '../in', '']) {
      expect(unchanged(s, () => incident(s.store, id, 'triage', atE(b, 20)))).toEqual({ ok: false, error: 'not_found' });
    }
    for (const actorId of [null, 'p-wang', COMPANION, 'p-zhou', 'operator']) {
      expect(unchanged(s, () => incident(s.store, inc, 'triage', atE(b, 20), actorId))).toEqual({ ok: false, error: 'not_found' });
    }
    // a second granted moderator who is no party and not the reporter may triage
    grant(s.store, 'p-zhou');
    expect(incident(s.store, inc, 'triage', atE(b, 20), 'p-zhou')).toMatchObject({ ok: true });
  });

  it('a triaged blocking incident still blocks V6 and auto-settle; once closed it no longer blocks (§C.10)', () => {
    const s = fresh();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const inc = fileBy(s.store, b, COMPANION, 'routine', atE(b, 5));
    okInc(incident(s.store, inc, 'triage', atE(b, 6)));
    expect(unchanged(s, () => confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 7) }))).toEqual({ ok: false, error: 'incident_open' });
    okInc(incident(s.store, inc, 'close', atE(b, 8)));
    okResult(confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 9) }));
    expect(visitRow(s.store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed' });
    coherent(s.store);
  });

  it('N38: post-settlement incidents can be filed, triaged and closed; settlements, payouts and the ledger never change', () => {
    const s = fresh();
    const b = disputed(s);
    okResult(resolve(s.store, b, 'payout', atE(b, 60)));
    const money = () => ({
      settlements: s.store.db.prepare('SELECT * FROM visit_settlements ORDER BY booking_id').all(),
      payouts: s.store.db.prepare('SELECT * FROM mock_payouts ORDER BY booking_id').all(),
      ledger: s.store.db.prepare('SELECT * FROM mock_ledger_entries ORDER BY rowid').all(),
      visit: visitRow(s.store, b.id),
      dispute: disputeRow(s.store, b.id),
    });
    const m0 = money();
    const inc = fileBy(s.store, b, COMPANION, 'urgent', atE(b, 70));
    expect(incidentRow(s.store, inc)).toMatchObject({ post_settlement: 1, blocking: 0, status: 'open' });
    okInc(incident(s.store, inc, 'triage', atE(b, 71)));
    okInc(incident(s.store, inc, 'close', atE(b, 72)));
    expect(money()).toEqual(m0);
    coherent(s.store);
  });
});

describe('queue ordering of review visits end to end (review Info-6)', () => {
  it('a review visit with an urgent incident precedes an older review visit without one', () => {
    const s = fresh();
    const a = confirmedSelf(s.store);
    const m = confirmedManaged(s.store);
    toAwaiting(s.store, a);
    okResult(disputeVisit(s.store, { actorId: 'p-wang', bookingId: a.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(a, 10) })); // older update, no incident
    toAwaiting(s.store, m);
    okResult(disputeVisit(s.store, { actorId: 'p-li-daughter', bookingId: m.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(m, 10) }));
    fileBy(s.store, m, COMPANION, 'urgent', atE(m, 20));
    const q = moderatorQueue(s.store, MOD)!;
    expect(q.visits.map((v) => v.booking_id)).toEqual([m.id, a.id]);
    expect(moderatorQueue(s.store, 'p-wang')).toBeNull();
  });
});
