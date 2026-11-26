// M06 T2: database-level invariants of the booking tables, exercised with DIRECT SQL that
// bypasses every domain rule (M06_PLAN.md §3, §4.2, §6 layer (a), §8.1; B1–B20). Each forbidden
// statement must be refused by the database itself. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { BOOKING_COLUMNS } from '../../src/store/schema.ts';
import { acceptProposal, createFromProfile } from '../../src/store/proposals.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, confirmBooking, consent, fresh, NOW, PLACES, reagree } from '../support/bookings.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-sql-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const run = (sql: string, ...args: (string | number | null)[]) => store.db.prepare(sql).run(...args);
/** Runs statements in one transaction and expects the database to refuse (rolled back). */
function refused(fn: () => void, pattern: RegExp = /./) {
  store.db.exec('BEGIN');
  try {
    expect(fn).toThrow(pattern);
  } finally {
    store.db.exec('ROLLBACK');
  }
}
const PATTERN = /not a permitted write pattern/;
const T = '2026-12-01T09:00:00.000Z';
let seq = 0;
const vcId = () => `vc-ffff${String(++seq).padStart(12, '0')}`;
const mlId = () => `ml-ffff${String(++seq).padStart(12, '0')}`;
const insertConsent = (bookingId: string, s: number, decision: string, o: Record<string, string | number> = {}) => {
  const b = fresh(store, bookingId);
  run(
    'INSERT INTO visit_consents (id, booking_id, seq, revision_no, meeting_place_id, stage, decision, method, actor, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    vcId(),
    bookingId,
    (o.seq as number) ?? s,
    (o.revision_no as number) ?? b.revision_no,
    (o.meeting_place_id as string) ?? b.meeting_place_id,
    'prior',
    decision,
    (o.method as string) ?? 'operator_simulation',
    (o.actor as string) ?? 'operator',
    T,
  );
};
const insertLedger = (bookingId: string, kind: string, o: Record<string, string | number | null> = {}) => {
  const b = fresh(store, bookingId);
  run(
    'INSERT INTO mock_ledger_entries (id, booking_id, kind, amount_fen, payer_account_id, idempotency_key, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    (o.id as string) ?? mlId(),
    bookingId,
    kind,
    (o.amount_fen as number) ?? b.amount_fen,
    (o.payer_account_id as string) ?? b.requester_account_id,
    o.idempotency_key === undefined ? (kind === 'charge' ? `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}` : null) : o.idempotency_key,
    T,
  );
};

/** A pending Path B booking with the venue accepted (version 2). */
function pendingAccepted() {
  const id = agreedPathB(store);
  const b = book(store, id, PLACES.homeLi);
  acceptVenue(store, b.id);
  return fresh(store, b.id);
}

describe('B1: booking identity is immutable (13 columns)', () => {
  it('every identity column refuses a direct UPDATE, even inside an otherwise valid U1 write', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi); // venue not yet accepted: a U1 write passes bk_update_guard
    const identity: [string, string | number][] = [
      ['id', 'bk-ffffffffffffffff'],
      ['proposal_id', 'ng-ffffffffffffffff'],
      ['revision_no', 9],
      ['recipient_id', 'r-wang'],
      ['requester_account_id', 'p-wang'],
      ['companion_account_id', 'p-zhou'],
      ['meeting_place_id', PLACES.homeWang],
      ['start_local', '2026-12-22T15:00'],
      ['start_min', 1],
      ['end_min', 2],
      ['duration_min', 60],
      ['amount_fen', 2000],
      ['created_at', 'x'],
    ];
    for (const [col, v] of identity) {
      refused(
        () => run(`UPDATE bookings SET ${col} = ?, version = 2, updated_at = ?, venue_accepted_at = ?, venue_accepted_by = 'p-chen' WHERE id = ?`, v, T, T, b.id),
        // proposal_id / revision_no also break U1's agreed-revision condition, so bk_update_guard may
        // fire first; either way the write is refused by the database.
        col === 'proposal_id' || col === 'revision_no' ? /identity is immutable|not a permitted write pattern/ : /identity is immutable/,
      );
    }
    const sql = (store.db.prepare("SELECT sql FROM sqlite_master WHERE name = 'bk_identity_immutable'").get() as { sql: string }).sql;
    for (const [col] of identity) expect(sql, col).toContain(col);
    // Control: the same U1 write without an identity change is accepted.
    store.db.exec('BEGIN');
    run("UPDATE bookings SET version = 2, updated_at = ?, venue_accepted_at = ?, venue_accepted_by = 'p-chen' WHERE id = ?", T, T, b.id);
    store.db.exec('ROLLBACK');
  });
});

describe('B2–B5 and B13: inserts', () => {
  function rawInsert(o: Record<string, string | number | null>) {
    const b = fresh(store, o.__from as string);
    const row: Record<string, string | number | null> = { ...b, id: 'bk-ffffffffffffff01', status: 'pending', version: 1, consent_seq: 0, venue_accepted_at: null, venue_accepted_by: null, end_reason: null, confirmed_at: null, ended_at: null, ...o };
    delete row.__from;
    run(`INSERT INTO bookings (${BOOKING_COLUMNS.join(', ')}) VALUES (${BOOKING_COLUMNS.map(() => '?').join(', ')})`, ...BOOKING_COLUMNS.map((c) => row[c] as string | number | null));
  }
  it('swapped parties, wrong terms, stale revision, wrong venue, non-initial state are refused', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    run("UPDATE bookings SET status = 'void', end_reason = 'requester_cancelled', ended_at = ?, version = 2, updated_at = ? WHERE id = ?", T, T, b.id); // free the live slot
    const from = { __from: b.id };
    refused(() => rawInsert({ ...from, companion_account_id: 'p-zhou' }), /invalid new booking/);
    refused(() => rawInsert({ ...from, requester_account_id: 'p-wang' }), /invalid new booking/);
    refused(() => rawInsert({ ...from, amount_fen: 9900 }), /invalid new booking/);
    refused(() => rawInsert({ ...from, meeting_place_id: PLACES.homeWang }), /invalid new booking/);
    refused(() => rawInsert({ ...from, meeting_place_id: PLACES.xicheng }), /invalid new booking/);
    refused(() => rawInsert({ ...from, status: 'confirmed', confirmed_at: T }), /invalid new booking/);
    refused(() => rawInsert({ ...from, version: 2 }), /invalid new booking/);
    refused(() => rawInsert({ ...from, start_min: 1 }), /CHECK/);
    refused(() => rawInsert({ ...from, id: b.id }), /invalid new booking/); // REPLACE defence
    reagree(store, id, 'p-li-daughter', 'p-chen', { priceFen: 9500 });
    refused(() => rawInsert({ ...from }), /invalid new booking/); // revision 1 is no longer agreed
  });
  it('B13: at most one live booking per proposal', () => {
    const b = pendingAccepted();
    refused(() => rawInsert({ __from: b.id, id: 'bk-ffffffffffffff02' } as Record<string, string>), /UNIQUE|invalid new booking/);
  });
});

describe('B10/B11: U1–U5 are the only permitted updates (23 direct-SQL negatives)', () => {
  it('1–3: version must be +1; updated_at never goes backwards', () => {
    const b = pendingAccepted();
    refused(() => run("UPDATE bookings SET venue_accepted_at = venue_accepted_at, updated_at = ? WHERE id = ?", T, b.id), PATTERN); // version unchanged
    refused(() => run('UPDATE bookings SET version = version + 2 WHERE id = ?', b.id), PATTERN);
    refused(() => run("UPDATE bookings SET version = version + 1, updated_at = '2000-01-01T00:00:00.000Z' WHERE id = ?", b.id), PATTERN);
  });
  it('5–7: venue accepted only once, only by the companion, only while pending', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    refused(() => run("UPDATE bookings SET version = 2, updated_at = ?, venue_accepted_at = ?, venue_accepted_by = 'p-li-daughter' WHERE id = ?", T, T, b.id), PATTERN);
    acceptVenue(store, b.id);
    refused(() => run("UPDATE bookings SET version = 3, updated_at = ?, venue_accepted_at = ?, venue_accepted_by = 'p-chen' WHERE id = ?", T, T, b.id), PATTERN);
    const b2 = book(store, agreedPathA(store), PLACES.haidian);
    run("UPDATE bookings SET status = 'void', end_reason = 'requester_cancelled', ended_at = ?, version = 2, updated_at = ? WHERE id = ?", T, T, b2.id);
    refused(() => run("UPDATE bookings SET version = 3, updated_at = ?, venue_accepted_at = ?, venue_accepted_by = 'p-chen' WHERE id = ?", T, T, b2.id), PATTERN);
  });
  it('8–11: consent_seq only with its consent row; +2 never; grant needs a grant row and an accepted venue', () => {
    const b = pendingAccepted();
    refused(() => run('UPDATE bookings SET version = 3, updated_at = ?, consent_seq = 1 WHERE id = ?', T, b.id), PATTERN);
    refused(() => run('UPDATE bookings SET version = 3, updated_at = ?, consent_seq = 2 WHERE id = ?', T, b.id), PATTERN);
    refused(() => {
      insertConsent(b.id, 1, 'refuse');
      run('UPDATE bookings SET version = 3, updated_at = ?, consent_seq = 1 WHERE id = ?', T, b.id); // U2 with a refuse row
    }, PATTERN);
    const id = agreedPathA(store);
    const b2 = book(store, id, PLACES.haidian);
    refused(() => insertConsent(b2.id, 1, 'grant', { method: 'self_account', actor: 'p-wang' }), /recipient channel/); // venue not accepted
  });
  it('12–13: void with a decline reason needs the matching row; never with a charge', () => {
    const b = pendingAccepted();
    refused(() => run("UPDATE bookings SET version = 3, updated_at = ?, status = 'void', end_reason = 'consent_refused', ended_at = ? WHERE id = ?", T, T, b.id), PATTERN);
    consent(store, b.id, 'grant');
    refused(() => {
      insertLedger(b.id, 'charge');
      run("UPDATE bookings SET version = 4, updated_at = ?, status = 'void', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T, T, b.id);
    }, PATTERN);
  });
  it('14–17: confirm needs a charge, a grant, an agreed revision and no overlap', () => {
    const b = pendingAccepted();
    const confirm = (v: number) => run("UPDATE bookings SET version = ?, updated_at = ?, status = 'confirmed', confirmed_at = ? WHERE id = ?", v, T, T, b.id);
    refused(() => confirm(3), PATTERN); // no consent, no charge
    consent(store, b.id, 'grant');
    refused(() => confirm(4), PATTERN); // no charge
    refused(() => {
      insertLedger(b.id, 'charge');
      run("UPDATE proposals SET status = 'withdrawn', agreed_revision = NULL, updated_at = ? WHERE id = ?", T, b.proposal_id);
      confirm(4);
    }, PATTERN); // stale proposal
  });
  it('17: confirm is refused when it would overlap a confirmed booking of the same recipient (B14)', () => {
    const a = agreedPathA(store, 'p-chen'); // 王阿姨 Sat 12-19 10:00–12:00
    confirmBooking(store, a, PLACES.haidian, '5f0c3a1e-9a2b-4c3d-8e4f-0a1b2c3d4e5f');
    const zhou = (store.db.prepare("SELECT id FROM companion_profiles WHERE persona_id = 'p-zhou'").get() as { id: string }).id;
    const c = createFromProfile(store, {
      actorId: 'p-wang',
      profileId: zhou,
      input: { recipientId: 'r-wang', category: 'chat', placeType: 'public', areaCode: 'bj-chaoyang', startLocal: '2026-12-19T11:00', durationMin: 60, priceFen: 5000 },
      now: NOW,
    });
    if (!c.ok) throw new Error(JSON.stringify(c));
    acceptProposal(store, { actorId: 'p-zhou', proposalId: c.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    const b = book(store, c.proposal.id, PLACES.chaoyang);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    refused(() => {
      insertLedger(b.id, 'charge');
      run("UPDATE bookings SET version = 4, updated_at = ?, status = 'confirmed', confirmed_at = ? WHERE id = ?", T, T, b.id);
    }, PATTERN);
  });
  it('18–22: cancel needs a release; terminal rows are frozen; no confirmed → confirmed', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    refused(() => run("UPDATE bookings SET version = version + 1, updated_at = ?, status = 'cancelled', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T, T, b.id), PATTERN);
    refused(() => run('UPDATE bookings SET version = version + 1, updated_at = ? WHERE id = ?', T, b.id), PATTERN); // confirmed → confirmed
    const v = pendingAccepted();
    run("UPDATE bookings SET status = 'void', end_reason = 'requester_cancelled', ended_at = ?, version = 3, updated_at = ? WHERE id = ?", T, T, v.id);
    refused(() => run("UPDATE bookings SET version = 4, updated_at = ?, status = 'confirmed', confirmed_at = ?, end_reason = NULL, ended_at = NULL WHERE id = ?", T, T, v.id), PATTERN);
    refused(() => run("UPDATE bookings SET version = 4, updated_at = ?, end_reason = 'companion_cancelled' WHERE id = ?", T, v.id), PATTERN);
    // DV-9 (M07 B1): the approved fixture-v7 invariant needs the pre-visit settlement marker before a release.
    run("INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, 'release', 'party_cancel_early', ?, ?)", b.id, fresh(store, b.id).requester_account_id, T);
    insertLedger(b.id, 'release');
    run("UPDATE bookings SET version = version + 1, updated_at = ?, status = 'cancelled', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T, T, b.id);
    refused(() => run("UPDATE bookings SET version = version + 1, updated_at = ?, status = 'confirmed', end_reason = NULL, ended_at = NULL WHERE id = ?", T, b.id), PATTERN);
  });
  it('23: a consent row must carry seq = consent_seq + 1 and the booking’s revision and venue', () => {
    const b = pendingAccepted();
    refused(() => insertConsent(b.id, 2, 'grant'), /recipient channel/);
    refused(() => insertConsent(b.id, 1, 'grant', { revision_no: 9 }), /recipient channel/);
    refused(() => insertConsent(b.id, 1, 'grant', { meeting_place_id: PLACES.xicheng }), /recipient channel/);
  });
});

describe('B7/B8: consent channel, actor and sequence in SQL', () => {
  it('manager, companion, wrong method or wrong actor are refused for an accountless recipient', () => {
    const b = pendingAccepted();
    refused(() => insertConsent(b.id, 1, 'grant', { method: 'self_account', actor: 'p-li-daughter' }), /recipient channel/);
    refused(() => insertConsent(b.id, 1, 'grant', { method: 'operator_simulation', actor: 'p-li-daughter' }), /recipient channel/);
    refused(() => insertConsent(b.id, 1, 'grant', { method: 'operator_simulation', actor: 'p-chen' }), /recipient channel/);
    refused(() => insertConsent(b.id, 1, 'withdraw'), /recipient channel/); // withdraw without a grant
  });
  it('own-account recipient: OPS method refused; double grant refused; consents are append-only', () => {
    const id = agreedPathA(store);
    const b = book(store, id, PLACES.haidian);
    acceptVenue(store, b.id);
    refused(() => insertConsent(b.id, 1, 'grant'), /recipient channel/); // operator for a self recipient
    consent(store, b.id, 'grant');
    refused(() => insertConsent(b.id, 2, 'grant', { method: 'self_account', actor: 'p-wang' }), /recipient channel/);
    refused(() => run("UPDATE visit_consents SET decision = 'refuse' WHERE booking_id = ?", b.id), /append-only/);
    refused(() => run('DELETE FROM visit_consents WHERE booking_id = ?', b.id), /fixture reset/);
  });
});

describe('B9: mock ledger', () => {
  it('charge needs a pending booking with a grant, the payer and the amount; one charge; unique keys; release only when confirmed', () => {
    const b = pendingAccepted();
    refused(() => insertLedger(b.id, 'charge'), /invalid mock ledger entry/); // no grant yet
    consent(store, b.id, 'grant');
    refused(() => insertLedger(b.id, 'charge', { payer_account_id: 'p-chen' }), /invalid mock ledger entry/);
    refused(() => insertLedger(b.id, 'charge', { amount_fen: 100 }), /invalid mock ledger entry/);
    refused(() => insertLedger(b.id, 'release'), /invalid mock ledger entry/); // not confirmed
    refused(() => insertLedger(b.id, 'charge', { idempotency_key: null }), /CHECK/);
    const id = agreedPathA(store);
    const conf = confirmBooking(store, id, PLACES.haidian, '7d9f8e6a-1b2c-4d3e-9f4a-5b6c7d8e9f0a');
    refused(() => insertLedger(b.id, 'charge', { idempotency_key: '7d9f8e6a-1b2c-4d3e-9f4a-5b6c7d8e9f0a' }), /invalid mock ledger entry|UNIQUE/);
    refused(() => insertLedger(conf.id, 'charge'), /invalid mock ledger entry/); // second charge
    refused(() => {
      // DV-9 (M07 B1): the approved fixture-v7 invariant needs the pre-visit settlement marker before a release.
      run("INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, 'release', 'party_cancel_early', ?, ?)", conf.id, fresh(store, conf.id).requester_account_id, T);
      insertLedger(conf.id, 'release');
      // DV-9: the first release really succeeded, so the database refusal below is the SECOND release.
      expect((store.db.prepare("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'").get(conf.id) as { n: number }).n).toBe(1);
      insertLedger(conf.id, 'release');
    }, /invalid mock ledger entry/);
    refused(() => run('UPDATE mock_ledger_entries SET amount_fen = 1 WHERE booking_id = ?', conf.id), /append-only/);
    refused(() => run('DELETE FROM mock_ledger_entries WHERE booking_id = ?', conf.id), /fixture reset/);
  });
});

describe('B15/B16: a confirmed booking freezes its proposal (expiry lapse allowed) and its order', () => {
  it('proposal: no counter/withdraw/reject by SQL; lapsed-expired allowed', () => {
    const id = agreedPathA(store);
    confirmBooking(store, id, PLACES.haidian);
    refused(() => run("UPDATE proposals SET status = 'withdrawn', agreed_revision = NULL, reserved = 0, updated_at = ? WHERE id = ?", T, id), /frozen/);
    refused(() => run("UPDATE proposals SET status = 'rejected', agreed_revision = NULL, reserved = 0, updated_at = ? WHERE id = ?", T, id), /frozen/);
    refused(() => run("UPDATE proposals SET status = 'lapsed', close_reason = 'order_changed', agreed_revision = NULL, reserved = 0 WHERE id = ?", id), /frozen/);
    store.db.exec('BEGIN');
    run("UPDATE proposals SET status = 'lapsed', close_reason = 'expired', agreed_revision = NULL, reserved = 0, updated_at = ? WHERE id = ?", T, id);
    store.db.exec('ROLLBACK');
  });
  it('order: every column update on a booked order is refused; allowed again after cancellation', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    for (const set of ["status = 'closed'", 'price_fen = 9000', 'revision = revision + 1', "description = 'x'"]) {
      refused(() => run(`UPDATE orders SET ${set} WHERE id = 'o-wang-1'`), /order with a confirmed booking is frozen/);
    }
    // DV-9 (M07 B1): the approved fixture-v7 invariant needs the pre-visit settlement marker before a release.
    run("INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, 'release', 'party_cancel_early', ?, ?)", b.id, fresh(store, b.id).requester_account_id, T);
    insertLedger(b.id, 'release');
    run("UPDATE bookings SET version = version + 1, updated_at = ?, status = 'cancelled', end_reason = 'requester_cancelled', ended_at = ? WHERE id = ?", T, T, b.id);
    run("UPDATE orders SET description = description WHERE id = 'o-wang-1'");
  });
});

describe('B18: deletes only by the reset', () => {
  it('bookings, consents, ledger and venues cannot be deleted outside the reset lock', () => {
    const id = agreedPathA(store);
    confirmBooking(store, id, PLACES.haidian);
    for (const t of ['mock_ledger_entries', 'visit_consents', 'bookings', 'meeting_places']) refused(() => run(`DELETE FROM ${t}`), /fixture reset/);
  });
});

describe('B20 layer (a): no further booking on declined terms (four conditions)', () => {
  function declinedOnce() {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    consent(store, b.id, 'refuse');
    return { id, b: fresh(store, b.id) };
  }
  const rawBook = (proposalId: string, bkId: string) => {
    const p = store.getProposal(proposalId)!;
    const r = store.listRevisions(proposalId).find((x) => x.revision_no === p.current_revision)!;
    const start = Math.floor((Date.parse(`${r.start_local}:00Z`) - 8 * 3600_000) / 60000);
    run(
      `INSERT INTO bookings (${BOOKING_COLUMNS.join(', ')}) VALUES (${BOOKING_COLUMNS.map(() => '?').join(', ')})`,
      ...[bkId, proposalId, r.revision_no, p.recipient_id, p.requester_account_id, p.companion_account_id, PLACES.homeLi, r.start_local, start, start + r.duration_min, r.duration_min, r.price_fen, 'pending', null, 1, 0, null, null, T, T, null, null],
    );
  };
  it('(1) same declined revision', () => {
    const { id } = declinedOnce();
    refused(() => rawBook(id, 'bk-ffffffffffffff11'), /recipient declined/);
  });
  it('(2) same start and duration at a new revision (price-only change)', () => {
    const { id } = declinedOnce();
    reagree(store, id, 'p-li-daughter', 'p-chen', { priceFen: 9500 });
    refused(() => rawBook(id, 'bk-ffffffffffffff12'), /recipient declined/);
  });
  it('(3) two declines', () => {
    const { id } = declinedOnce();
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const b2 = book(store, id, PLACES.homeLi);
    acceptVenue(store, b2.id);
    consent(store, b2.id, 'refuse'); // the store also ends the proposal (layer b)
    run("UPDATE meta SET value = value WHERE key = 'environment'");
    expect(store.getProposal(id)!.status).toBe('withdrawn');
    // A crafted live agreement cannot be made on a terminal proposal, so assert the count condition
    // directly on the trigger text instead of a reachable insert.
    const sql = (store.db.prepare("SELECT sql FROM sqlite_master WHERE name = 'bk_reschedule_guard'").get() as { sql: string }).sql;
    expect(sql).toMatch(/count\(\*\) FROM bookings WHERE proposal_id = NEW\.proposal_id AND end_reason IN \('consent_refused', 'consent_withdrawn'\)\) >= 2/);
  });
  it('(4) one reschedule only: a second rescheduled revision is refused', () => {
    const { id } = declinedOnce();
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const b2 = book(store, id, PLACES.homeLi);
    // free the live slot without counting as a decline (companion venue decline)
    const v = fresh(store, b2.id);
    run("UPDATE bookings SET status = 'void', end_reason = 'venue_declined', ended_at = ?, version = 2, updated_at = ? WHERE id = ?", T, T, v.id);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-23T15:00' });
    refused(() => rawBook(id, 'bk-ffffffffffffff14'), /recipient declined/);
  });
});

describe('venue catalogue (B4, F2): read-only, unique, fictional, anonymous public labels', () => {
  const insertPlace = (o: Record<string, string | null>) =>
    run(
      'INSERT INTO meeting_places (id, kind, recipient_id, area_code, label_public_zh, label_public_en, label_party_zh, label_party_en, detail_zh, detail_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...(['id', 'kind', 'recipient_id', 'area_code', 'label_public_zh', 'label_public_en', 'label_party_zh', 'label_party_en', 'detail_zh', 'detail_en'].map(
        (k) => o[k] ?? null,
      ) as (string | null)[]),
    );
  const ok = {
    id: 'mp-ffffffffffffff01',
    kind: 'public',
    recipient_id: null,
    area_code: 'bj-haidian',
    label_public_zh: '【虚构】测试 · 海淀区',
    label_public_en: '[Fictional] Test · Haidian',
    label_party_zh: '【虚构】测试 · 海淀区',
    label_party_en: '[Fictional] Test · Haidian',
    detail_zh: '【虚构】测试细节',
    detail_en: '[Fictional] test detail',
  };
  it('a public label naming a persona, a duplicate label, a missing fictional marker or differing party label is refused', () => {
    refused(() => insertPlace({ ...ok, label_public_zh: '【虚构】王阿姨 · 海淀区', label_party_zh: '【虚构】王阿姨 · 海淀区' }), /must not identify a person/);
    refused(() => insertPlace({ ...ok, label_public_zh: '【虚构】海淀示例公园 · 南门广场 · 海淀区', label_party_zh: '【虚构】海淀示例公园 · 南门广场 · 海淀区' }), /already exists|UNIQUE/);
    refused(() => insertPlace({ ...ok, label_public_zh: '测试 · 海淀区', label_party_zh: '测试 · 海淀区' }), /CHECK/);
    refused(() => insertPlace({ ...ok, label_party_zh: '【虚构】另一个 · 海淀区' }), /CHECK/);
    refused(() => insertPlace({ ...ok, kind: 'home' }), /CHECK/);
    refused(() => run("UPDATE meeting_places SET detail_zh = '【虚构】x' WHERE id = ?", PLACES.homeLi), /read-only/);
    store.db.exec('BEGIN');
    insertPlace(ok); // a valid row is accepted
    store.db.exec('ROLLBACK');
  });
});

describe('B17: no fee column (schema inspection)', () => {
  it('no M06 table has a fee, commission or margin column', () => {
    for (const t of ['bookings', 'mock_ledger_entries', 'visit_consents', 'meeting_places']) {
      const cols = (store.db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
      expect(cols.filter((c) => /fee|commission|margin/i.test(c)), t).toEqual([]);
    }
  });
});
