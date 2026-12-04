// M10 Batch 1 T3 (AUTH-M10-B1; M10_PLAN.md §C.1, §C.4, §Q.1, §Q.5; T0-Q5): the fixture-v10 SQL guards that Batch 1
// is responsible for, exercised directly against a fresh store (scratch databases only):
//   - nullable favorite uniqueness through the two partial unique indexes (self scope vs manager scope);
//   - tombstones, the manager-authority guard and the reset-only delete;
//   - the enforcement ledger's CHECKs and append-only / insert-once guards;
//   - restriction composition: setAccountStatus is ledger-backed, atomic and on the demo-clock basis, and
//     clearing an OPS restriction never lifts another active restriction.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems, m08CoherenceProblems, m09CoherenceProblems, m10CoherenceProblems } from '../../src/store/schema.ts';

const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653'; // p-chen's companion profile
const ZHOU_PROFILE = 'cp-b40d6a1e93f7c285';
const id = (prefix: string, n: number) => `${prefix}-${n.toString(16).padStart(16, '0')}`;

let dir: string;
let s: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m10-sql-'));
  s = openStore(dir);
});
afterEach(() => {
  if (s.db.isOpen) s.close();
  rmSync(dir, { recursive: true, force: true });
});

const nowIso = () => new Date().toISOString();
const count = (sql: string, ...a: string[]) => (s.db.prepare(sql).get(...a) as { n: number }).n;
const status = (p: string) => s.db.prepare('SELECT status, reason_code, since FROM account_status WHERE persona_id = ?').get(p) as {
  status: string;
  reason_code: string | null;
  since: string;
};
const allCoherent = () => [...coherenceProblems(s.db), ...m08CoherenceProblems(s.db), ...m09CoherenceProblems(s.db), ...m10CoherenceProblems(s.db)];

function fav(n: number, owner: string, recipient: string | null, profile: string) {
  s.db.prepare('INSERT INTO favorites (id, owner_account_id, recipient_id, profile_id, created_at, removed_at) VALUES (?, ?, ?, ?, ?, NULL)').run(
    id('fv', n),
    owner,
    recipient,
    profile,
    nowIso(),
  );
}
const removeFav = (n: number) => s.db.prepare('UPDATE favorites SET removed_at = ? WHERE id = ?').run(nowIso(), id('fv', n));

describe('favorites (§Q.1): nullable uniqueness, tombstones, authority', () => {
  it('a second ACTIVE self-scope favorite of the same profile is refused even though recipient_id is NULL', () => {
    fav(1, 'p-wang', null, CHEN_PROFILE);
    expect(() => fav(2, 'p-wang', null, CHEN_PROFILE)).toThrow(/UNIQUE constraint failed/);
    fav(3, 'p-wang', null, ZHOU_PROFILE); // another profile is fine
  });

  it('manager scope is unique per (owner, recipient, profile) and independent of the self scope', () => {
    fav(1, 'p-li-daughter', 'r-li', CHEN_PROFILE);
    expect(() => fav(2, 'p-li-daughter', 'r-li', CHEN_PROFILE)).toThrow(/UNIQUE constraint failed/);
    fav(3, 'p-li-daughter', null, CHEN_PROFILE); // the manager's own self-scope favorite coexists
    expect(count('SELECT count(*) AS n FROM favorites WHERE removed_at IS NULL')).toBe(2);
  });

  it('removal is a one-way tombstone; re-favoriting inserts a NEW row', () => {
    fav(1, 'p-wang', null, CHEN_PROFILE);
    removeFav(1);
    expect(() => removeFav(1)).toThrow(/only ever removed, once/);
    expect(() => s.db.prepare('UPDATE favorites SET removed_at = NULL WHERE id = ?').run(id('fv', 1))).toThrow(/only ever removed, once/);
    fav(2, 'p-wang', null, CHEN_PROFILE);
    expect(() => fav(3, 'p-wang', null, CHEN_PROFILE)).toThrow(/UNIQUE constraint failed/);
    expect(count("SELECT count(*) AS n FROM favorites WHERE owner_account_id = 'p-wang'")).toBe(2);
  });

  it('refuses a manager-scope favorite without an active authorization, a favorite of one\'s own profile, and any delete', () => {
    expect(() => fav(1, 'p-wang', 'r-li', CHEN_PROFILE)).toThrow(/invalid favorite/);
    expect(() => fav(2, 'p-chen', null, CHEN_PROFILE)).toThrow(/invalid favorite/);
    expect(() => s.db.prepare('INSERT INTO favorites VALUES (?, ?, NULL, ?, ?, ?)').run(id('fv', 3), 'p-wang', CHEN_PROFILE, nowIso(), nowIso())).toThrow(
      /invalid favorite/,
    );
    fav(4, 'p-wang', null, CHEN_PROFILE);
    expect(() => s.db.prepare('DELETE FROM favorites').run()).toThrow(/deleted only by the fixture reset/);
  });
});

/** A report-threshold temporary restriction of `hours` on `subject`, inserted through the guards. */
function temporaryRisk(n: number, subject: string, hours = 24): string {
  const at = nowIso();
  s.db
    .prepare(
      `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by, booking_id,
         evidence_kind, evidence_id, appeal_deadline, created_at)
       VALUES (?, ?, 'temporary_risk', 'report_threshold', 'marketplace', 'report_threshold', ?, strftime('%Y-%m-%dT%H:%M:%fZ', ?, ?), NULL, NULL,
         NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+14 days'), ?)`,
    )
    .run(id('ea', n), subject, at, at, `+${hours} hours`, at, at);
  return id('ea', n);
}
/** Mirrors the stored status into account_status, as the B2 composition will. */
const markRestricted = (p: string, reason: string) =>
  s.db.prepare("UPDATE account_status SET status = 'restricted', reason_code = ?, since = ? WHERE persona_id = ?").run(reason, nowIso(), p);

describe('enforcement ledger guards (§C.4)', () => {
  it('a temporary restriction is bounded by 72 hours and must carry the 14-day appeal deadline', () => {
    expect(() => temporaryRisk(1, 'p-chen', 73)).toThrow(/CHECK constraint failed/);
    temporaryRisk(2, 'p-chen', 72);
    const at = nowIso();
    expect(() =>
      s.db
        .prepare(
          `INSERT INTO enforcement_actions VALUES (?, 'p-zhou', 'temporary_risk', 'report_threshold', 'marketplace', NULL, ?,
             strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+1 hours'), NULL, NULL, NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+13 days'), ?)`,
        )
        .run(id('ea', 3), at, at, at, at),
    ).toThrow(/CHECK constraint failed/);
  });

  it('a suspension needs a moderator, a reason and substantiated evidence; an OPS action cannot claim a moderator origin', () => {
    const at = nowIso();
    const ins = (n: number, kind: string, origin: string, decidedBy: string | null, evKind: string | null, evId: string | null) =>
      s.db
        .prepare(
          `INSERT INTO enforcement_actions VALUES (?, 'p-chen', ?, ?, 'marketplace', 'conduct', ?, NULL, ?, NULL, ?, ?,
             CASE WHEN ? = 'suspension' THEN strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+14 days') END, ?)`,
        )
        .run(id('ea', n), kind, origin, at, decidedBy, evKind, evId, kind, at, at);
    // SQLite runs BEFORE INSERT triggers ahead of CHECK constraints, so either refusal may answer first.
    const refused = /CHECK constraint failed|invalid enforcement action/;
    expect(() => ins(1, 'suspension', 'moderator', 'p-moderator', null, null)).toThrow(refused);
    expect(() => ins(2, 'suspension', 'moderator', 'p-moderator', 'incident', 'in-0000000000000000')).toThrow(/invalid enforcement action/);
    expect(() => ins(3, 'ops_simulated', 'moderator', null, null, null)).toThrow(/CHECK constraint failed/);
    expect(() => ins(4, 'suspension', 'moderator', 'p-chen', 'incident', 'x')).toThrow(refused); // self-decided
    expect(count('SELECT count(*) AS n FROM enforcement_actions')).toBe(0);
  });

  it('a non-migration action starts when it is created; actions are append-only and lifts insert-once', () => {
    const at = nowIso();
    expect(() =>
      s.db
        .prepare("INSERT INTO enforcement_actions VALUES (?, 'p-chen', 'ops_simulated', 'ops', 'marketplace', NULL, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?)")
        .run(id('ea', 1), '2026-01-01T00:00:00.000Z', at),
    ).toThrow(/invalid enforcement action/);
    // origin = migration is reserved to the v9→v10 conversion (review L4): refused once the database is fixture-v10.
    expect(() =>
      s.db
        .prepare("INSERT INTO enforcement_actions VALUES (?, 'p-chen', 'ops_simulated', 'migration', 'marketplace', NULL, 'legacy', NULL, NULL, NULL, NULL, NULL, NULL, ?)")
        .run(id('ea', 9), at),
    ).toThrow(/invalid enforcement action/);
    const a = temporaryRisk(2, 'p-chen');
    expect(() => s.db.prepare("UPDATE enforcement_actions SET reason_code = 'x' WHERE id = ?").run(a)).toThrow(/append-only/);
    expect(() => s.db.prepare('DELETE FROM enforcement_actions').run()).toThrow(/deleted only by the fixture reset/);
    // ops_clear only lifts the OPS demo control; a moderator lift needs a genuine moderator who is not the subject.
    expect(() => s.db.prepare("INSERT INTO enforcement_lifts VALUES (?, 'ops_clear', NULL, ?)").run(a, nowIso())).toThrow(/invalid lift/);
    expect(() => s.db.prepare("INSERT INTO enforcement_lifts VALUES (?, 'moderator_lift', 'p-wang', ?)").run(a, nowIso())).toThrow(/invalid lift/);
    s.db.prepare("INSERT INTO enforcement_lifts VALUES (?, 'moderator_lift', 'p-moderator', ?)").run(a, nowIso());
    expect(() => s.db.prepare("INSERT INTO enforcement_lifts VALUES (?, 'moderator_lift', 'p-moderator-2', ?)").run(a, nowIso())).toThrow(/invalid lift/);
    expect(() => s.db.prepare("UPDATE enforcement_lifts SET at = at WHERE action_id = ?").run(a)).toThrow(/insert-once/);
  });
});

describe('restriction composition through setAccountStatus (T0-Q5)', () => {
  it('restricting appends one ops_simulated action at demo time and keeps the inherited stored row', () => {
    s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'demo_risk', since: '2026-11-20T00:00:00.000Z' });
    expect(status('p-chen')).toEqual({ status: 'restricted', reason_code: 'demo_risk', since: '2026-11-20T00:00:00.000Z' });
    const acts = s.dumpM10Tables().enforcement_actions;
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ subject_account_id: 'p-chen', kind: 'ops_simulated', origin: 'ops', reason_code: 'demo_risk', ends_at: null });
    expect(acts[0]!.starts_at).toBe(acts[0]!.created_at);
    expect(s.getAccountState('p-chen')?.status).toBe('restricted');
    expect(allCoherent()).toEqual([]);
  });

  it('clearing lifts only the OPS actions; the stored row is the inherited one when nothing else is active', () => {
    s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'a', since: '2026-11-20T00:00:00.000Z' });
    s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'b', since: '2026-11-21T00:00:00.000Z' });
    s.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: '2026-11-22T00:00:00.000Z' });
    expect(status('p-chen')).toEqual({ status: 'active', reason_code: null, since: '2026-11-22T00:00:00.000Z' });
    const m10 = s.dumpM10Tables();
    expect(m10.enforcement_lifts.map((l) => l.basis)).toEqual(['ops_clear', 'ops_clear']);
    expect(m10.enforcement_lifts.every((l) => l.actor_account_id === null)).toBe(true);
    expect(allCoherent()).toEqual([]);
    // Clearing again changes nothing in the ledger.
    s.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: '2026-11-22T00:00:00.000Z' });
    expect(s.dumpM10Tables().enforcement_lifts).toHaveLength(2);
  });

  it('clearing an OPS restriction never lifts another active restriction: the account stays restricted by it', () => {
    const risk = temporaryRisk(1, 'p-chen');
    markRestricted('p-chen', 'report_threshold');
    s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'ops_demo', since: '2026-11-20T00:00:00.000Z' });
    s.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: '2026-11-22T00:00:00.000Z' });
    const row = status('p-chen');
    expect(row.status).toBe('restricted');
    expect(row.reason_code).toBe('report_threshold');
    const m10 = s.dumpM10Tables();
    expect(m10.enforcement_lifts.map((l) => l.action_id)).not.toContain(risk);
    expect(m10.enforcement_lifts.map((l) => l.basis)).toEqual(['ops_clear']);
    expect(s.getAccountState('p-chen')?.status).toBe('restricted');
    expect(allCoherent()).toEqual([]);
    // Once the other restriction is lifted by a moderator, clearing yields active.
    s.db.prepare("INSERT INTO enforcement_lifts VALUES (?, 'moderator_lift', 'p-moderator', ?)").run(risk, nowIso());
    s.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: '2026-11-23T00:00:00.000Z' });
    expect(status('p-chen').status).toBe('active');
    expect(allCoherent()).toEqual([]);
  });

  it('is atomic: a failing write leaves neither the ledger nor the stored status changed, also inside a caller transaction', () => {
    const before = JSON.stringify([s.dumpM10Tables(), status('p-chen')]);
    s.db.exec("CREATE TEMP TRIGGER boom BEFORE UPDATE ON main.account_status BEGIN SELECT RAISE(ABORT, 'boom'); END");
    expect(() => s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'x', since: nowIso() })).toThrow(/boom/);
    expect(JSON.stringify([s.dumpM10Tables(), status('p-chen')])).toBe(before);
    s.db.exec('DROP TRIGGER temp.boom');
    // Nested in a caller's transaction: it commits or rolls back with the caller.
    s.db.exec('BEGIN IMMEDIATE');
    s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'x', since: nowIso() });
    expect(s.db.isTransaction).toBe(true);
    s.db.exec('ROLLBACK');
    expect(JSON.stringify([s.dumpM10Tables(), status('p-chen')])).toBe(before);
  });

  it('the coherence rule uses the same time basis as the store, including the persisted high-water (review L1)', () => {
    temporaryRisk(1, 'p-chen', 1); // stored status stays active (as after expiry)
    expect(m10CoherenceProblems(s.db)).toEqual(['active_with_active_action:p-chen']);
    // Demo time moved past the end through the high-water only (wall + offset is still before it).
    s.db.prepare('UPDATE demo_clock SET high_water_ms = ? WHERE id = 1').run(Date.now() + 2 * 3_600_000);
    expect(m10CoherenceProblems(s.db)).toEqual([]);
  });

  it('uses the demo-clock time basis', () => {
    s.db.prepare('UPDATE demo_clock SET offset_ms = ? WHERE id = 1').run(10 * 86_400_000);
    const t0 = Date.now() + 10 * 86_400_000;
    s.setAccountStatus({ personaId: 'p-zhou', status: 'restricted', reasonCode: null, since: nowIso() });
    const created = Date.parse(s.dumpM10Tables().enforcement_actions[0]!.created_at);
    expect(created).toBeGreaterThanOrEqual(t0 - 1000);
    expect(created).toBeLessThan(t0 + 60_000);
  });

  it('refuses a persona that is not a login-capable account, unchanged', () => {
    expect(() => s.setAccountStatus({ personaId: 'p-li-recipient', status: 'restricted', reasonCode: null, since: nowIso() })).toThrow(/invalid_persona/);
    expect(s.dumpM10Tables().enforcement_actions).toEqual([]);
  });
});
