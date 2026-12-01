// M05 T2: database-level invariants of the negotiation tables, exercised with DIRECT SQL that
// bypasses every domain rule (M05_PLAN.md §3.2, §9.1, §9.3; I1–I12, I9a–c). Each forbidden
// statement must be refused by the database itself. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { DB_FILE_NAME, openStore, type Store } from '../../src/store/db.ts';
import { acceptProposal, counterProposal, createFromOrder, createFromProfile, lapseLiveProposalsForOrder } from '../../src/store/proposals.ts';
import { resetToFixture } from '../../src/store/reset.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m05-sql-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const NOW = new Date('2026-12-01T02:00:00Z');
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
/** Like refused(), but the violation is only detected at COMMIT (deferred FK, I12). */
function refusedAtCommit(fn: () => void) {
  store.db.exec('BEGIN');
  fn();
  expect(() => store.db.exec('COMMIT')).toThrow(/FOREIGN KEY/i);
  store.db.exec('ROLLBACK');
}

/** An open order-origin proposal (小周 → o-wang-1) at revision 1. */
function openProposal(): string {
  const r = createFromOrder(store, {
    actorId: 'p-zhou',
    ref: FIXTURE_ORDER_REFS['o-wang-1']!,
    input: { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 },
    now: NOW,
  });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.proposal.id;
}
function agreedProposal(): string {
  const id = openProposal();
  const r = acceptProposal(store, { actorId: 'p-wang', proposalId: id, input: { expectedRevision: 1 }, now: NOW });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return id;
}
/** A full valid proposal row for raw inserts (on o-li-1 by 小陈), with overrides. */
function rawRow(over: Record<string, string | number | null> = {}) {
  const row: Record<string, string | number | null> = {
    id: 'ng-00000000000000aa',
    origin: 'order',
    order_id: 'o-li-1',
    order_revision: store.getOrder('o-li-1')!.revision,
    profile_id: null,
    requester_account_id: 'p-li-daughter',
    recipient_id: 'r-li',
    companion_account_id: 'p-chen',
    category: 'chat',
    place_type: 'home',
    city_code: 'beijing',
    area_code: 'bj-xicheng',
    status: 'open',
    close_reason: null,
    current_revision: 1,
    agreed_revision: null,
    reserved: 0,
    created_at: 't',
    updated_at: 't',
    ...over,
  };
  const cols = Object.keys(row);
  return () => run(`INSERT INTO proposals (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c]!));
}

describe('I1 NULL-safe agreed_revision (§9.3 truth table)', () => {
  it('agreed with agreed_revision = current is valid (set through the engine)', () => {
    const id = agreedProposal();
    expect(store.getProposal(id)).toMatchObject({ status: 'agreed', agreed_revision: 1, current_revision: 1 });
  });
  it('agreed with NULL, a stale or a future agreed_revision is refused', () => {
    const id = agreedProposal();
    for (const v of [null, 0, 2]) refused(() => run('UPDATE proposals SET agreed_revision = ? WHERE id = ?', v, id), /CHECK|agreement/);
  });
  it('a non-agreed row with any agreed_revision is refused', () => {
    const open = openProposal();
    refused(() => run('UPDATE proposals SET agreed_revision = 1 WHERE id = ?', open), /CHECK/);
    const agreed = agreedProposal2();
    for (const status of ['open', 'withdrawn', 'rejected']) {
      refused(() => run('UPDATE proposals SET status = ?, reserved = 0 WHERE id = ?', status, agreed), /CHECK|reopen/);
    }
    refused(() => run("UPDATE proposals SET status = 'lapsed', close_reason = 'expired', reserved = 0 WHERE id = ?", agreed), /CHECK/);
  });
  it('current_revision NULL, 0, negative, text or real is refused (NOT NULL / CHECK / STRICT)', () => {
    for (const v of [null, 0, -1, 'abc', '3', 3.5]) refused(rawRow({ current_revision: v }), /NOT NULL|CHECK|cannot store|datatype|invalid new proposal/i);
  });
  it('the CHECK/STRICT layer alone (guard triggers dropped in a rolled-back transaction) refuses every invalid I1 row', () => {
    const cases: Record<string, string | number | null>[] = [
      { status: 'agreed', agreed_revision: null, reserved: 1 }, // agreed without agreed_revision
      { status: 'agreed', agreed_revision: 2, reserved: 1 }, // agreed with a different revision
      { status: 'open', agreed_revision: 1 }, // non-agreed with a stale agreed revision
      { status: 'withdrawn', agreed_revision: 1 },
      { status: 'lapsed', close_reason: 'expired', agreed_revision: 1 },
      { current_revision: null },
      { current_revision: 0 },
      { current_revision: 'abc' },
      { current_revision: 3.5 },
      { agreed_revision: 'x', status: 'agreed', reserved: 1 },
    ];
    for (const c of cases) {
      store.db.exec('BEGIN');
      try {
        store.db.exec('DROP TRIGGER proposal_insert_guard');
        expect(rawRow(c), JSON.stringify(c)).toThrow(/NOT NULL|CHECK|cannot store|datatype/i);
      } finally {
        store.db.exec('ROLLBACK');
      }
    }
    // The valid combinations pass the CHECK layer (and then fail only the deferred I12 at commit).
    const valid: Record<string, string | number | null>[] = [{ status: 'open' }, { status: 'agreed', agreed_revision: 1, reserved: 1 }, { status: 'rejected' }];
    for (const c of valid) {
      store.db.exec('BEGIN');
      store.db.exec('DROP TRIGGER proposal_insert_guard');
      expect(rawRow(c), JSON.stringify(c)).not.toThrow();
      store.db.exec('ROLLBACK');
    }
    expect(store.db.prepare("SELECT name FROM sqlite_master WHERE name = 'proposal_insert_guard'").get()).toBeTruthy();
  });
  it('STRICT tables refuse text in INTEGER columns and integers in TEXT columns', () => {
    refused(rawRow({ reserved: 'no' }), /cannot store|datatype/i);
    refused(() => run('INSERT INTO maintenance_lock (id, purpose) VALUES (?, ?)', 'one', 'fixture_reset'), /cannot store|datatype|CHECK/i);
  });

  function agreedProposal2(): string {
    const r = createFromOrder(store, {
      actorId: 'p-chen',
      ref: FIXTURE_ORDER_REFS['o-li-1']!,
      input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 },
      now: NOW,
    });
    if (!r.ok) throw new Error(JSON.stringify(r));
    acceptProposal(store, { actorId: 'p-li-daughter', proposalId: r.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    return r.proposal.id;
  }
});

describe('I2 agreement only with both acceptances of the current revision', () => {
  it('agreed with only the proposer acceptance is refused', () => {
    const id = openProposal();
    refused(() => run("UPDATE proposals SET status = 'agreed', agreed_revision = 1, reserved = 1 WHERE id = ?", id), /both acceptances/);
  });
  it('agreed after a counter, with both acceptances only on the OLD revision, is refused', () => {
    const id = agreedProposal();
    const r = counterProposal(store, { actorId: 'p-zhou', proposalId: id, input: { expectedRevision: 1, priceFen: 10000 }, now: NOW });
    expect(r.ok).toBe(true);
    refused(() => run("UPDATE proposals SET status = 'agreed', agreed_revision = 2 WHERE id = ?", id), /both acceptances/);
  });
});

describe('I3/I4/I5/I6 reservation', () => {
  it('reserved on a terminal or a profile-origin proposal is refused; agreed order proposal without reservation is refused', () => {
    const agreed = agreedProposal();
    refused(() => run('UPDATE proposals SET reserved = 0 WHERE id = ?', agreed), /CHECK/);
    refused(() => run("UPDATE proposals SET status = 'withdrawn', agreed_revision = NULL WHERE id = ?", agreed), /CHECK/); // still reserved
    const b = createFromProfile(store, {
      actorId: 'p-wang',
      profileId: store.getCompanionProfileByPersona('p-zhou')!.id,
      input: { recipientId: 'r-wang', category: 'mahjong', placeType: 'public', areaCode: 'bj-chaoyang', startLocal: '2026-12-19T14:00', durationMin: 120, priceFen: 10000 },
      now: NOW,
    });
    if (!b.ok) throw new Error(JSON.stringify(b));
    refused(() => run('UPDATE proposals SET reserved = 1 WHERE id = ?', b.proposal.id), /CHECK|only taken by an agreement/);
    refused(() => run('UPDATE proposals SET reserved = 2 WHERE id = ?', b.proposal.id), /CHECK/);
    refused(() => run('UPDATE proposals SET reserved = NULL WHERE id = ?', b.proposal.id), /NOT NULL/);
  });
  it('a second reservation on the same order is refused (I5)', () => {
    agreedProposal(); // o-wang-1 reserved by 小周
    // A competitor written directly, then reserved directly.
    store.db.exec('BEGIN');
    try {
      store.db.exec('DROP TRIGGER proposal_insert_guard'); // bypass I6 to reach I5 (rolled back below)
      run(
        `INSERT INTO proposals (id, origin, order_id, order_revision, requester_account_id, recipient_id, companion_account_id,
           category, place_type, city_code, area_code, status, current_revision, reserved, created_at, updated_at)
         VALUES ('ng-00000000000000bb', 'order', 'o-wang-1', ?, 'p-wang', 'r-wang', 'p-chen', 'mahjong', 'public', 'beijing',
           'bj-haidian', 'open', 1, 1, 't', 't')`,
        store.getOrder('o-wang-1')!.revision,
      );
      throw new Error('should have been refused');
    } catch (e) {
      expect(String(e)).toMatch(/UNIQUE/);
    } finally {
      store.db.exec('ROLLBACK');
    }
    expect(store.db.prepare("SELECT name FROM sqlite_master WHERE name = 'proposal_insert_guard'").get()).toBeTruthy();
  });
  it('no new proposal on a reserved order, and new rows must start open/rev 1/unreserved (I6)', () => {
    agreedProposal();
    refused(rawRow({ order_id: 'o-wang-1', requester_account_id: 'p-wang', recipient_id: 'r-wang', companion_account_id: 'p-chen', category: 'mahjong', place_type: 'public', area_code: 'bj-haidian', order_revision: store.getOrder('o-wang-1')!.revision }), /invalid new proposal/);
    refused(rawRow({ status: 'agreed', agreed_revision: 1, reserved: 1 }), /invalid new proposal|CHECK/);
    refused(rawRow({ current_revision: 2 }), /invalid new proposal/);
    refused(rawRow({ reserved: 1 }), /invalid new proposal/);
  });
});

describe('I7 duplicates, origin columns, close_reason and catalog CHECKs', () => {
  it('a duplicate live application is refused', () => {
    openProposal();
    store.db.exec('BEGIN');
    try {
      expect(() => {
        // Second row by 小周 on o-wang-1 (I7); revision row is irrelevant because the insert itself fails.
        const rev = store.getOrder('o-wang-1')!.revision;
        run(
          `INSERT INTO proposals (id, origin, order_id, order_revision, requester_account_id, recipient_id, companion_account_id,
             category, place_type, city_code, area_code, status, current_revision, reserved, created_at, updated_at)
           VALUES ('ng-00000000000000cc', 'order', 'o-wang-1', ?, 'p-wang', 'r-wang', 'p-zhou', 'mahjong', 'public', 'beijing',
             'bj-haidian', 'open', 1, 0, 't', 't')`,
          rev,
        );
      }).toThrow(/UNIQUE/);
    } finally {
      store.db.exec('ROLLBACK');
    }
  });
  it('origin/column mismatches and close_reason rules are refused', () => {
    refused(rawRow({ profile_id: store.getCompanionProfileByPersona('p-chen')!.id }), /CHECK/);
    refused(rawRow({ order_revision: null }), /CHECK/);
    refused(rawRow({ origin: 'profile' }), /CHECK/);
    refused(rawRow({ close_reason: 'expired' }), /CHECK|invalid new proposal/);
    refused(rawRow({ city_code: 'shanghai' }), /CHECK/);
    refused(rawRow({ category: 'nursing' }), /CHECK/);
    refused(rawRow({ id: 'o-proposal' }), /CHECK/);
    refused(rawRow({ companion_account_id: 'p-li-daughter' }), /CHECK/); // requester = companion
    const id = openProposal();
    refused(() => run("UPDATE proposals SET status = 'lapsed', reserved = 0 WHERE id = ?", id), /CHECK/); // lapsed needs a reason
    refused(() => run("UPDATE proposals SET close_reason = 'expired' WHERE id = ?", id), /CHECK/); // reason only when lapsed
  });
});

describe('I8 frozen terminal rows, immutable identity, +1 revision steps', () => {
  it('terminal rows cannot change', () => {
    const id = openProposal();
    run("UPDATE proposals SET status = 'withdrawn' WHERE id = ?", id);
    refused(() => run("UPDATE proposals SET status = 'open' WHERE id = ?", id), /terminal/);
    refused(() => run("UPDATE proposals SET updated_at = 'x' WHERE id = ?", id), /terminal/);
  });
  it('identity columns are immutable', () => {
    const id = openProposal();
    for (const [col, v] of [
      ['companion_account_id', 'p-chen'],
      ['requester_account_id', 'p-li-daughter'],
      ['order_id', 'o-li-1'],
      ['order_revision', 99],
      ['area_code', 'bj-chaoyang'],
      ['category', 'chat'],
      ['origin', 'profile'],
    ] as const) {
      refused(() => run(`UPDATE proposals SET ${col} = ? WHERE id = ?`, v, id), /immutable|CHECK/);
    }
  });
  it('revision numbers only advance by one, only while open; reopening needs a new revision', () => {
    const id = openProposal();
    refused(() => run('UPDATE proposals SET current_revision = 3 WHERE id = ?', id), /exactly one/);
    refused(() => run('UPDATE proposals SET current_revision = 0 WHERE id = ?', id), /exactly one|CHECK/);
    const agreed = agreedProposal2b();
    refused(() => run("UPDATE proposals SET status = 'open', agreed_revision = NULL WHERE id = ?", agreed), /reopen/);
  });
  function agreedProposal2b(): string {
    const r = createFromOrder(store, {
      actorId: 'p-chen',
      ref: FIXTURE_ORDER_REFS['o-li-1']!,
      input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 },
      now: NOW,
    });
    if (!r.ok) throw new Error(JSON.stringify(r));
    acceptProposal(store, { actorId: 'p-li-daughter', proposalId: r.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    return r.proposal.id;
  }
});

describe('I9a–c append-only outside the guarded reset', () => {
  it('DELETE on revisions, acceptances or proposals without the lock is refused (I9a)', () => {
    const id = openProposal();
    refused(() => run('DELETE FROM proposal_acceptances WHERE proposal_id = ?', id), /deleted only by the fixture reset/);
    refused(() => run('DELETE FROM proposal_revisions WHERE proposal_id = ?', id), /deleted only by the fixture reset/);
    refused(() => run('DELETE FROM proposals WHERE id = ?', id), /deleted only by the fixture reset/);
  });
  it('UPDATE on revisions or acceptances is refused even while the lock is held (I9b)', () => {
    const id = openProposal();
    refused(() => {
      run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
      run('UPDATE proposal_revisions SET price_fen = 9000 WHERE proposal_id = ?', id);
    }, /immutable/);
    refused(() => {
      run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
      run("UPDATE proposal_acceptances SET accepted_at = 'x' WHERE proposal_id = ?", id);
    }, /immutable/);
    refused(() => {
      run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
      run("UPDATE maintenance_lock SET purpose = 'fixture_reset'");
    }, /not updatable/);
  });
  it('the lock can only be taken in an isolated-demo database (I9c), and only for fixture_reset', () => {
    refused(() => {
      run("UPDATE meta SET value = 'production' WHERE key = 'environment'");
      run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
    }, /isolated-demo/);
    refused(() => run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'cleanup')"), /CHECK/);
    refused(() => run("INSERT INTO maintenance_lock (id, purpose) VALUES (2, 'fixture_reset')"), /CHECK/);
  });
  it('reset deletes under the lock and leaves the lock empty; a fault rolls everything back', () => {
    const id = openProposal();
    expect(() => resetToFixture(store, { actor: 'operator', afterRestore: () => { throw new Error('injected fault'); } })).toThrow(/injected fault/);
    expect(store.getProposal(id)).toBeDefined();
    expect(store.listRevisions(id)).toHaveLength(1);
    expect((store.db.prepare('SELECT count(*) AS n FROM maintenance_lock').get() as { n: number }).n).toBe(0);
    resetToFixture(store, { actor: 'operator' });
    expect(store.getProposal(id)).toBeUndefined();
    expect((store.db.prepare('SELECT count(*) AS n FROM maintenance_lock').get() as { n: number }).n).toBe(0);
  });
  it('a database with a committed lock row is refused on open (fail closed, never auto-cleared)', () => {
    store.close();
    const raw = new DatabaseSync(join(dir, DB_FILE_NAME));
    raw.exec("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
    raw.close();
    expect(() => openStore(dir)).toThrow(/unexpected maintenance lock/);
    const check = new DatabaseSync(join(dir, DB_FILE_NAME), { readOnly: true });
    expect((check.prepare('SELECT count(*) AS n FROM maintenance_lock').get() as { n: number }).n).toBe(1);
    check.close();
    // Re-open a fresh store for afterEach.
    const fixer = new DatabaseSync(join(dir, DB_FILE_NAME));
    fixer.exec('DELETE FROM maintenance_lock');
    fixer.close();
    store = openStore(dir);
  });
});

describe('I10/I11 revisions and acceptances only for the current revision, by the right account', () => {
  const rev = (id: string, n: number, by: string, acct: string) => () =>
    run(
      `INSERT INTO proposal_revisions (proposal_id, revision_no, proposed_by, proposed_by_account, start_local, duration_min, price_fen, created_at)
       VALUES (?, ?, ?, ?, '2026-12-19T10:00', 120, 9000, 't')`,
      id,
      n,
      by,
      acct,
    );
  const acc = (id: string, n: number, party: string, acct: string) => () =>
    run('INSERT INTO proposal_acceptances (proposal_id, revision_no, party, account_id, accepted_at) VALUES (?, ?, ?, ?, ?)', id, n, party, acct, 't');

  it('a revision that is not the current one, or by the wrong account, or on a non-open proposal is refused', () => {
    const id = openProposal();
    refused(rev(id, 2, 'companion', 'p-zhou'), /current revision/);
    refused(rev(id, 1, 'companion', 'p-zhou'), /UNIQUE|PRIMARY|current revision/);
    refused(() => {
      run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id);
      rev(id, 2, 'companion', 'p-chen')();
    }, /by that party/);
    refused(() => {
      run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id);
      rev(id, 2, 'requester', 'p-zhou')();
    }, /by that party/);
    refused(rev(id, 1, 'companion', 'p-zhou'), /./);
    const agreed = agreedProposal3();
    refused(rev(agreed, 2, 'requester', 'p-li-daughter'), /current revision/); // agreed: needs reopen first
    refused(() => {
      run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id);
      rev(id, 2, 'companion', 'p-zhou')();
      run('INSERT INTO proposal_revisions VALUES (?, 2, ?, ?, ?, 120, 1999, ?)', id, 'companion', 'p-zhou', '2026-12-19T10:00', 't');
    }, /UNIQUE|PRIMARY|CHECK|current/);
    refused(() => {
      run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id);
      run(
        `INSERT INTO proposal_revisions VALUES (?, 2, 'companion', 'p-zhou', '2026-12-19 10:00', 120, 9000, 't')`,
        id,
      );
    }, /CHECK/);
  });

  it('an acceptance of an old revision, by the wrong account, or on a non-open proposal is refused; duplicates hit the PK', () => {
    const id = openProposal();
    refused(acc(id, 1, 'requester', 'p-li-daughter'), /by that party/);
    refused(acc(id, 1, 'companion', 'p-zhou'), /UNIQUE|PRIMARY|current revision/);
    refused(acc(id, 2, 'requester', 'p-wang'), /current revision|FOREIGN/);
    const r = counterProposal(store, { actorId: 'p-zhou', proposalId: id, input: { expectedRevision: 1, priceFen: 10000 }, now: NOW });
    expect(r.ok).toBe(true);
    refused(acc(id, 1, 'requester', 'p-wang'), /current revision/); // old revision
    run("UPDATE proposals SET status = 'withdrawn', reserved = 0 WHERE id = ?", id);
    refused(acc(id, 2, 'requester', 'p-wang'), /open proposal/);
  });

  function agreedProposal3(): string {
    const r = createFromOrder(store, {
      actorId: 'p-chen',
      ref: FIXTURE_ORDER_REFS['o-li-1']!,
      input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 },
      now: NOW,
    });
    if (!r.ok) throw new Error(JSON.stringify(r));
    acceptProposal(store, { actorId: 'p-li-daughter', proposalId: r.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    return r.proposal.id;
  }
});

describe('I12 the current revision exists at COMMIT (deferred composite FK)', () => {
  it('a proposal without its revision row cannot commit', () => {
    refusedAtCommit(rawRow());
  });
  it('advancing current_revision without inserting the revision cannot commit', () => {
    const id = openProposal();
    refusedAtCommit(() => run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id));
  });
});

describe('CR-006 adversarial review regressions', () => {
  it('F1: REPLACE conflict resolution cannot rewrite revisions, acceptances or revive a terminal proposal', () => {
    const id = openProposal();
    refused(
      () => run("INSERT OR REPLACE INTO proposal_revisions VALUES (?, 1, 'companion', 'p-zhou', '2026-12-19T10:00', 120, 50000, 't')", id),
      /current revision/,
    );
    refused(() => run("REPLACE INTO proposal_acceptances VALUES (?, 1, 'companion', 'p-zhou', 'x')", id), /current revision/);
    run("UPDATE proposals SET status = 'withdrawn' WHERE id = ?", id);
    const order = store.getOrder('o-wang-1')!;
    refused(
      () =>
        run(
          `INSERT OR REPLACE INTO proposals (id, origin, order_id, order_revision, requester_account_id, recipient_id, companion_account_id,
             category, place_type, city_code, area_code, status, current_revision, reserved, created_at, updated_at)
           VALUES (?, 'order', 'o-wang-1', ?, 'p-wang', 'r-wang', 'p-chen', 'mahjong', 'public', 'beijing', 'bj-haidian', 'open', 1, 0, 't', 't')`,
          id,
          order.revision,
        ),
      /invalid new proposal/,
    );
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', companion_account_id: 'p-zhou' });
    expect(store.listRevisions(id).map((r) => r.price_fen)).toEqual([8000]);
  });

  it('F2: two +1 steps in one transaction (a revision gap) are refused', () => {
    const id = openProposal();
    refused(() => {
      run('UPDATE proposals SET current_revision = 2 WHERE id = ?', id);
      run('UPDATE proposals SET current_revision = 3 WHERE id = ?', id);
    }, /exactly one/);
  });

  it('F5: a reservation cannot be taken without an agreement', () => {
    const id = openProposal();
    refused(() => run('UPDATE proposals SET reserved = 1 WHERE id = ?', id), /only taken by an agreement/);
  });

  it('F3: an extra trigger on an M05 table, or a weakened same-name trigger, makes open refuse', () => {
    store.close();
    const file = join(dir, DB_FILE_NAME);
    for (const sql of [
      "CREATE TRIGGER sneaky AFTER UPDATE ON proposals BEGIN INSERT INTO maintenance_lock VALUES (1, 'fixture_reset'); DELETE FROM proposal_acceptances; DELETE FROM maintenance_lock; END",
      'CREATE TRIGGER sneaky2 AFTER UPDATE ON orders BEGIN DELETE FROM proposal_acceptances; END',
      'CREATE INDEX extra_idx ON proposals (status)',
    ]) {
      const raw = new DatabaseSync(file);
      raw.exec(sql);
      raw.close();
      expect(() => openStore(dir), sql).toThrow(/fixture-v8 schema mismatch/); // M06 baseline (OD-M6-12): v6SchemaProblems keeps the exact V5 comparison // M07 baseline (DV-5)
      const fix = new DatabaseSync(file);
      fix.exec(`DROP ${sql.includes('INDEX') ? 'INDEX extra_idx' : sql.includes('sneaky2') ? 'TRIGGER sneaky2' : 'TRIGGER sneaky'}`);
      fix.close();
    }
    const raw = new DatabaseSync(file);
    raw.exec('DROP TRIGGER proposal_delete_guard');
    raw.exec('CREATE TRIGGER proposal_delete_guard BEFORE DELETE ON proposals WHEN 0 BEGIN SELECT 1; END');
    raw.close();
    expect(() => openStore(dir)).toThrow(/proposal_delete_guard differs/);
    rmSync(file);
    store = openStore(dir); // fresh store for afterEach
  });

  it('F8: the M03 lapse hook refuses to run outside a transaction', () => {
    expect(() => lapseLiveProposalsForOrder(store, 'o-wang-1', 'order_changed', NOW)).toThrow(/inside the caller/);
  });
});

