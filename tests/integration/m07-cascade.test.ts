// M07 Batch 1 T2 (AUTH-M07-B1; OD-M7-27): the hybrid settlement enforcement, proven with a RAW
// DatabaseSync connection in AUTOCOMMIT mode (no store, no transactionStrict). Visit-bound
// settlements are statement-atomic through vst_cascade (N72–N75); the M06 pre-visit residual is
// committable by direct SQL and caught only by the startup coherence check (N76, L-M7-2); schema
// tampering is caught by the closed-world v7 check (N77, L-M7-9). Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { BASIS_CLOSE_REASON, type VisitBoundBasis } from '../../src/domain/visits.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { advance, arrivalDecision, arrive, confirmedA, confirmedB, count, run, tAt, toAwaitingReview, toDisputed, visitOf } from '../support/visits.ts';

let dir: string;
let store: Store;
let raw: DatabaseSync | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07-cascade-'));
  store = openStore(dir);
});
afterEach(() => {
  raw?.close();
  raw = undefined;
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});
/** Hands the database to a raw autocommit connection (the store is closed first). */
function rawDb(): DatabaseSync {
  store.close();
  raw = new DatabaseSync(join(dir, 'demo.sqlite'), { enableForeignKeyConstraints: true });
  expect(raw.isTransaction).toBe(false);
  return raw;
}
const settleRaw = (db: DatabaseSync, b: BookingRow, basis: string, atMin: number) =>
  db
    .prepare('INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)')
    .run(b.id, ['requester_confirmed', 'auto_window', 'moderator_payout'].includes(basis) ? 'payout' : 'release', basis, 'raw-sql', tAt(b, atMin));
const n = (db: DatabaseSync, table: string, id: string, extra = '') =>
  (db.prepare(`SELECT count(*) AS n FROM ${table} WHERE booking_id = ?${extra}`).get(id) as { n: number }).n;
const visit = (db: DatabaseSync, id: string) => db.prepare('SELECT state, close_reason FROM visits WHERE booking_id = ?').get(id) as { state: string; close_reason: string | null } | undefined;

describe('N72–N75: visit-bound settlements are statement-atomic even in autocommit (OD-M7-27)', () => {
  it('N72: one raw INSERT on a clean awaiting_review visit writes settlement + payout + closed/completed, all or nothing', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    const db = rawDb();
    settleRaw(db, b, 'requester_confirmed', 300);
    expect(db.isTransaction).toBe(false);
    expect([n(db, 'visit_settlements', b.id), n(db, 'mock_payouts', b.id), n(db, 'mock_ledger_entries', b.id, " AND kind = 'release'")]).toEqual([1, 1, 0]);
    expect(visit(db, b.id)).toEqual({ state: 'closed', close_reason: 'completed' });
    const p = db.prepare('SELECT payee_account_id, amount_fen, id FROM mock_payouts WHERE booking_id = ?').get(b.id) as { payee_account_id: string; amount_fen: number; id: string };
    expect(p.payee_account_id).toBe(b.companion_account_id);
    expect(p.amount_fen).toBe(b.amount_fen);
    expect(p.id).toMatch(/^po-[0-9a-f]{16}$/);
    expect(coherenceProblems(db)).toEqual([]);
  });
  it('N73: violated preconditions (a disputed visit) leave nothing committed', () => {
    const b = confirmedA(store);
    toDisputed(store, b);
    const db = rawDb();
    expect(() => settleRaw(db, b, 'requester_confirmed', 300)).toThrow(/invalid visit settlement/);
    expect([n(db, 'visit_settlements', b.id), n(db, 'mock_payouts', b.id)]).toEqual([0, 0]);
    expect(visit(db, b.id)!.state).toBe('disputed');
  });
  it('N74: after a settlement no further money row can be written directly (release or payout)', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b);
    const db = rawDb();
    settleRaw(db, b, 'requester_confirmed', 300);
    expect(() =>
      db.prepare("INSERT INTO mock_ledger_entries VALUES ('ml-00000000000000dd', ?, 'release', ?, ?, NULL, ?)").run(b.id, b.amount_fen, b.requester_account_id, tAt(b, 301)),
    ).toThrow(/invalid mock ledger entry/);
    expect(() =>
      db.prepare("INSERT INTO mock_payouts VALUES (?, 'po-00000000000000dd', ?, ?, 'requester_confirmed', ?)").run(b.id, b.companion_account_id, b.amount_fen, tAt(b, 301)),
    ).toThrow(/invalid mock payout|UNIQUE/);
    expect([n(db, 'mock_payouts', b.id), n(db, 'mock_ledger_entries', b.id, " AND kind = 'release'")]).toEqual([1, 0]);
  });
  it('N75: a failure INSIDE the cascade (the visit update refused) rolls the settlement and the payout back too', () => {
    const b = confirmedA(store);
    toAwaitingReview(store, b, { checkoutMin: 100 }); // visit updated_at = start + 100 min
    const db = rawDb();
    // The settlement guard passes (it checks the pre-state, not time), the payout insert passes, but the
    // cascade's visit UPDATE would move updated_at backwards (start + 50 < start + 100): vs_update_guard aborts.
    expect(() => settleRaw(db, b, 'requester_confirmed', 50)).toThrow(/not a permitted write pattern/);
    expect([n(db, 'visit_settlements', b.id), n(db, 'mock_payouts', b.id)]).toEqual([0, 0]);
    expect(visit(db, b.id)!.state).toBe('awaiting_review');
    expect(db.isTransaction).toBe(false);
  });
});

describe('N76 (documented residual L-M7-2) and N77 (L-M7-9)', () => {
  it('N76: a direct-SQL pre-visit settlement + release WITHOUT the U5 cancel IS committable; the next open refuses', () => {
    const b = confirmedA(store);
    const db = rawDb();
    db.prepare("INSERT INTO visit_settlements VALUES (?, 'release', 'party_cancel_early', 'raw-sql', '2026-12-01T09:00:00.000Z')").run(b.id);
    db.prepare("INSERT INTO mock_ledger_entries VALUES ('ml-00000000000000ee', ?, 'release', ?, ?, NULL, '2026-12-01T09:00:00.000Z')").run(b.id, b.amount_fen, b.requester_account_id);
    // Stated, not hidden: the orphan is committed (the booking is still confirmed) …
    expect((db.prepare('SELECT status FROM bookings WHERE id = ?').get(b.id) as { status: string }).status).toBe('confirmed');
    // … money stays single-disposition (no payout can follow) …
    expect(() => db.prepare("INSERT INTO mock_payouts VALUES (?, 'po-00000000000000ee', ?, ?, 'moderator_payout', '2026-12-02T00:00:00.000Z')").run(b.id, b.companion_account_id, b.amount_fen)).toThrow(/invalid mock payout/);
    expect(coherenceProblems(db)).toEqual([`pre_visit_settlement_not_cancelled:${b.id}`]);
    raw!.close();
    raw = undefined;
    // … and the startup coherence check refuses the database, unchanged (OD-M7-26).
    expect(() => openStore(dir)).toThrow(/M07 coherence check failed.*pre_visit_settlement_not_cancelled/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-cascade-x-')));
  });
  it('N77: dropping vst_cascade makes the next open refuse (closed-world v7 structure check)', () => {
    rawDb().exec('DROP TRIGGER vst_cascade');
    raw!.close();
    raw = undefined;
    expect(() => openStore(dir)).toThrow(/missing vst_cascade|fixture-v7 schema mismatch/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-cascade-x-')));
  });
});

describe('every visit-bound basis closes with its mapped reason and exactly one money row', () => {
  type Case = { basis: VisitBoundBasis; path: 'A' | 'B'; setup: (b: BookingRow) => void; atMin: number };
  const cases: Case[] = [
    { basis: 'auto_window', path: 'A', setup: (b) => toAwaitingReview(store, b), atMin: 1540 },
    { basis: 'moderator_payout', path: 'A', setup: (b) => toDisputed(store, b), atMin: 400 },
    { basis: 'moderator_release', path: 'B', setup: (b) => toDisputed(store, b), atMin: 400 },
    { basis: 'arrival_refused', path: 'B', setup: (b) => (arrive(store, b, -10), arrivalDecision(store, b, 'refuse', -5)), atMin: -5 },
    { basis: 'recipient_stopped', path: 'A', setup: (b) => (arrive(store, b, -10), arrivalDecision(store, b, 'withdraw', -5)), atMin: -5 },
    { basis: 'recipient_stopped', path: 'B', setup: () => undefined, atMin: 120 }, // scheduled, at or after E: inserted closed
    { basis: 'recipient_unavailable', path: 'A', setup: (b) => arrive(store, b, -10), atMin: 20 },
    { basis: 'companion_no_show', path: 'A', setup: () => undefined, atMin: 30 },
    { basis: 'no_visit', path: 'B', setup: () => undefined, atMin: 90 + 60 },
    { basis: 'not_checked_in', path: 'A', setup: (b) => (arrive(store, b, -10), arrivalDecision(store, b, 'grant', -9), advance(store, b, 'arrival_confirmed', -9)), atMin: 180 },
    { basis: 'emergency_pre_checkin', path: 'A', setup: () => undefined, atMin: 0 },
    { basis: 'authority_revoked', path: 'B', setup: (b) => arrive(store, b, -10), atMin: 5 },
  ];
  for (const c of cases) {
    it(`${c.basis} (path ${c.path})`, () => {
      const b = c.path === 'A' ? confirmedA(store) : confirmedB(store);
      c.setup(b);
      run(store, 'INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)', b.id,
        ['auto_window', 'moderator_payout'].includes(c.basis) ? 'payout' : 'release', c.basis, 'test', tAt(b, c.atMin));
      expect(visitOf(store, b.id)).toMatchObject({ state: 'closed', close_reason: BASIS_CLOSE_REASON[c.basis] });
      const payout = ['auto_window', 'moderator_payout'].includes(c.basis);
      expect(count(store, 'mock_payouts', 'booking_id = ?', b.id)).toBe(payout ? 1 : 0);
      expect(count(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'release'", b.id)).toBe(payout ? 0 : 1);
      expect(coherenceProblems(store.db)).toEqual([]);
    });
  }
  it('time-bound bases are refused before their time (no-show before S+30, no_visit before G, unavailable before arrival+30)', () => {
    const a = confirmedA(store);
    expect(() => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'companion_no_show', 'x', ?)", a.id, tAt(a, 29))).toThrow(/invalid visit settlement/);
    expect(() => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'no_visit', 'x', ?)", a.id, tAt(a, 179))).toThrow(/invalid visit settlement/);
    expect(() => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'emergency_pre_checkin', 'x', ?)", a.id, tAt(a, -1))).toThrow(/invalid visit settlement/);
    arrive(store, a, -10);
    expect(() => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'recipient_unavailable', 'x', ?)", a.id, tAt(a, 19))).toThrow(/invalid visit settlement/);
    expect(() => run(store, "INSERT INTO visit_settlements VALUES (?, 'release', 'authority_revoked', 'x', ?)", a.id, tAt(a, 5))).toThrow(/invalid visit settlement/); // self binding
  });
});
